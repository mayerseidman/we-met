// ══════════════════════════════════════════════════════════════
// lib/parseContact.js
// Turns raw OCR text into { name, phones, instagrams } and
// (emails are only spotted so they get cleaned out of the text — they're never kept)
// decides if it's CLEAN (auto-save), REVIEW (needs a human) or UNREADABLE.
//
// Order of checks:
//   1. Instagram search ("C foloowthispersom") → the search field decides
//   2. List of accounts with no search field → UNREADABLE
//   3. Instagram profile → name above the post/follower counts, handle from chip/header
//   4. General text (notes, messages) → patterns + name heuristic
// ══════════════════════════════════════════════════════════════

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
// digits with optional + ( ) - . spaces; no colons, so times like 7:30 don't match
const PHONE_RE = /(?<![A-Za-z0-9_])\+?\(?\d[\d\s().-]{5,}\d(?![A-Za-z0-9_])/g // not inside usernames like garfield9995299
const HANDLE_RE = /(?:^|[\s(:])@([a-z0-9._]{2,30})/gi
const IG_LABEL_RE = /\b(?:ig|insta|instagram)\b\s*[:\-]?\s*@?([a-z0-9._]{2,30})/gi
const NAME_INTRO_RE = /\b(?:[Ii]t'?s|[Ii]'?m|[Ii]m|[Tt]his is|[Mm]y name is|[Nn]ame\s*:)[ \t]+([A-Z][a-zA-Z'-]+(?:[ \t]+[A-Z][a-zA-Z'-]+)?)/
const NAME_INTRO_LOWER_RE = /\b(?:it'?s|i'?m|this is|my name is)[ \t]+([a-z][a-z'-]{1,20})\b/i
const LONE_HANDLE_RE = /^[a-z0-9._]{3,30}$/ // lowercase only — real handles are lowercase

// Words that look like names in short lines but aren't
const STOP_WORDS = new Set([
    'hey', 'hi', 'hello', 'yo', 'call', 'text', 'me', 'my', 'number', 'phone', 'cell', 'ig', 'insta',
    'instagram', 'follow', 'email', 'mail', 'from', 'the', 'at', 'camp', 'see', 'you', 'u', 'thanks',
    'message', 'contact', 'save', 'info', 'today', 'yesterday', 'am', 'pm', 'stage', 'set', 'followers',
    'following', 'posts', 'edit', 'profile', 'share', 'imessage', 'whatsapp', 'delivered', 'read',
    'main', 'sunset', 'sunrise', 'lineup', 'schedule', 'map', 'gate', 'tent', 'dome',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december',
    // phone/app interface words that show up in screenshots
    'private', 'meeting', 'start', 'transcribing', 'ask', 'ai', 'sms', 'mms', 'texting', 'video', 'videos',
    'contact', 'info', 'search', 'notifications', 'archive', 'snooze', 'chat', 'theme', 'messages',
    'more', 'links', 'new', 'note', 'notes', 'done', 'back', 'cancel', 'untitled', 'send', 'reply',
    'add', 'block', 'report', 'details', 'mute', 'audio', 'voice', 'online', 'active', 'now', 'ago',
    'to', 'mobile', 'home', 'work', 'iphone', 'favorites', 'downtime', 'suggested', 'all',
    // keyboard suggestions / filler
    'so', 'she', 'he', 'we', 'they', 'ok', 'okay', 'yes', 'no', 'lol', 'and', 'the', 'i', 'a',
])

// "@" mentions that are not Instagram handles (Notion @Today, etc.)
const NOT_HANDLES = new Set(['today', 'yesterday', 'tomorrow', 'everyone', 'here', 'channel', 'all'])

const unique = (arr) => [...new Set(arr)]

// OCR reads icons at the start of a line as letters: search icon → "C"/"Q", Threads → "©", bullets → "•"
const stripIcon = (l) => l.replace(/^[CQ©@*•]\s+/, '')
// "mayers..." / "curious…" are cut off — never use them as a name or handle
const isCutOff = (l) => /(\.\.\.|…)$/.test(l)

function toLines(text) {
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
}

// ── 1. Instagram search ───────────────────────────────────────
// "C foloowthispersom" = search icon + what they typed. The typed text decides.
// Exact-match result row → that account (+ display name on the line below the username).
// No exact match → go strictly by what's typed.
function igSearch(lines) {
    const qi = lines.findIndex(l => /^[CQ]\s+[a-z0-9._]{2,30}$/.test(l))
    if (qi < 0) return null
    const q = stripIcon(lines[qi])
    if (STOP_WORDS.has(q)) return null

    for (let k = qi + 1; k < lines.length; k++) {
        // a username row, maybe with a verified tick read as "•"
        const m = lines[k].match(/^([a-z0-9._]{2,30})(?:\s*[•·✓].*)?$/i)
        if (!m || m[1].toLowerCase() !== q) continue
        const below = lines[k + 1] || ''
        const looksLikeName = /^[A-Za-zÀ-ÿ'][A-Za-zÀ-ÿ' .-]{1,40}$/.test(below)
            && !LONE_HANDLE_RE.test(below) && !/followers/i.test(below) && !isCutOff(below)
        return { instagram: q, name: looksLikeName ? titleCase(below) : '' }
    }
    return { instagram: q, name: '' }
}

// ── 2. A list of accounts (no search field) ───────────────────
// "folie.bouznika • 42.9K followers" on 2+ lines = many people, not one
function looksLikeAccountList(lines) {
    const rows = lines.filter(l => /^[a-z0-9._]{2,30}\s*[•·]\s*[\d.,]+\s*[KkMm]?\s+followers$/i.test(l))
    return rows.length >= 2
}

// ── 3. Instagram profile ──────────────────────────────────────
// Display name often sits right above the post/follower counts:
//   Mayer Seidman / 377 / 965 / posts / followers ...
// If it isn't there (older layout: name below the counts), guessName finds it.
function igProfile(lines) {
    const statsAt = lines.findIndex(l => /^(posts|followers|following)$/i.test(l))
    if (statsAt < 0) return null

    let j = statsAt - 1
    while (j >= 0 && /^[\d.,]+\s*[KkMm]?$/.test(lines[j])) j-- // skip 377, 965
    const nameLine = j >= 0 ? stripIcon(lines[j]) : ''
    const name = nameLine
        && !isCutOff(nameLine)
        && !LONE_HANDLE_RE.test(nameLine) // that's the username, not the name
        && !STOP_WORDS.has(nameLine.toLowerCase())
        && /^[A-Za-zÀ-ÿ'][A-Za-zÀ-ÿ' .-]{1,40}$/.test(nameLine)
        ? nameLine
        : ''

    // Handle: Threads chip "© mayerseidman" first,
    // else the first handle-looking line ABOVE the counts (not cut off)
    let instagram = null
    const chip = lines.find(l => /^[©@]\s*[a-z0-9._]{3,30}$/.test(l))
    if (chip) {
        instagram = chip.replace(/^[©@]\s*/, '')
    } else {
        const header = lines
            .slice(0, statsAt)
            .map(stripIcon)
            .find(l => !isCutOff(l) && LONE_HANDLE_RE.test(l) && /[a-z]/.test(l) && !/^\d+$/.test(l) && !STOP_WORDS.has(l))
        if (header) instagram = header
    }
    return { name, instagram }
}

// ── 4. General text ───────────────────────────────────────────
function findEmails(text) {
    return unique((text.match(EMAIL_RE) || []).map(e => e.toLowerCase()))
}

function findPhones(text) {
    const out = []
    for (const m of text.match(PHONE_RE) || []) {
        const digits = m.replace(/\D/g, '')
        if (digits.length < 7 || digits.length > 15) continue
        if (/^(19|20)\d{2}$/.test(digits)) continue // a year
        out.push(m.replace(/\s+/g, ' ').trim()) // numbers split across lines become one line
    }
    // de-dupe by digits
    const seen = new Set()
    return out.filter(p => {
        const d = p.replace(/\D/g, '')
        if (seen.has(d)) return false
        seen.add(d)
        return true
    })
}

function findInstagrams(text, emails) {
    const handles = []
    let m
    HANDLE_RE.lastIndex = 0
    while ((m = HANDLE_RE.exec(text))) {
        // real handles are lowercase; "@Today" style is a mention/date, not Instagram
        if (/^[A-Z][a-z]/.test(m[1])) continue
        handles.push(m[1])
    }
    IG_LABEL_RE.lastIndex = 0
    while ((m = IG_LABEL_RE.exec(text))) handles.push(m[1])
    // (profile usernames without @ are handled by igProfile)

    // drop the part after @ in emails (priya.k@gmail.com → "gmail.com" isn't a handle)
    const emailDomains = new Set(emails.map(e => e.split('@')[1]))
    return cleanHandles(handles).filter(h => !emailDomains.has(h))
}

function cleanHandles(handles) {
    return unique(
        handles
            .map(h => h.replace(/\.+$/, '').toLowerCase())
            .filter(h => h.length >= 2 && !NOT_HANDLES.has(h) && !/^\d+$/.test(h))
    )
}

function guessName(text, { emails, phones, instagrams }) {
    // 1. Strong: "it's Marco", "I'm Jess", "name: Priya"
    const intro = text.match(NAME_INTRO_RE)
    if (intro && !STOP_WORDS.has(intro[1].split(/\s+/)[0].toLowerCase())) {
        return { name: titleCase(intro[1]), confident: true }
    }
    const introLower = text.match(NAME_INTRO_LOWER_RE)
    if (introLower && !STOP_WORDS.has(introLower[1].toLowerCase())) {
        return { name: titleCase(introLower[1]), confident: false }
    }

    // 1b. Weak: "jess from the dome" → "Jess" (needs a human to confirm)
    const fromMatch = text.match(/(?:^|\n)\s*([A-Za-z][a-zA-Z'-]{1,20})\s+from\b/)
    if (fromMatch && !STOP_WORDS.has(fromMatch[1].toLowerCase())) {
        return { name: titleCase(fromMatch[1]), confident: false }
    }

    // 2. A short line that's just 1–3 name-looking words
    const candidates = []
    for (const line of toLines(text)) {
        if (isCutOff(line)) continue
        // strip icons + contact bits out of the line, keep what's left
        let rest = stripIcon(line)
        emails.forEach(e => { rest = rest.replace(new RegExp(escapeRe(e), 'i'), ' ') })
        phones.forEach(p => { rest = rest.replace(p, ' ') })
        instagrams.forEach(h => { rest = rest.replace(new RegExp('@?' + escapeRe(h), 'i'), ' ') })
        rest = rest.replace(/\b(ig|insta|instagram|email|phone|cell|number)\b\s*[:\-]?/gi, ' ')
        rest = rest.replace(/[—–\-|:,!.?()]+/g, ' ').replace(/\s+/g, ' ').trim()
        if (!rest) continue

        const words = rest.split(' ')
        if (words.length > 3) continue
        if (/^[A-Z]{1,3}$/.test(rest)) continue // avatar initials like "NA"
        if (!words.every(w => /^[A-Za-zÀ-ÿ'][A-Za-zÀ-ÿ'-]*$/.test(w))) continue
        if (words.some(w => STOP_WORDS.has(w.toLowerCase()))) continue
        const capitalized = words.every(w => /^[A-ZÀ-Þ]/.test(w))
        candidates.push({ name: titleCase(rest), confident: capitalized && words.length <= 3 })
    }
    if (candidates.length === 0) return { name: '', confident: false }
    const best = candidates.find(c => c.confident) || candidates[0]
    // two different confident names = probably two people or noise
    const confidentNames = unique(candidates.filter(c => c.confident).map(c => c.name))
    return { name: best.name, confident: best.confident && confidentNames.length === 1 }
}

// ── Main ──────────────────────────────────────────────────────
export function parseContact(rawText = '') {
    const text = (rawText || '')
        .replace(/ /g, ' ')
        .replace(/[‘’]/g, "'") // iPhone curly apostrophes: it’s → it's
        .replace(/[“”]/g, '"')
        .split(/\n\s*suggested for you/i)[0] // Instagram: everything after this is other people
    const lines = toLines(text)

    if (!text.trim()) return unreadable('Nothing useful found')

    // Instagram search screenshot: the search field decides, ignore the rest of the list
    const search = igSearch(lines)
    if (search) {
        return {
            status: search.name ? 'clean' : 'review',
            name: search.name,
            phones: [],
            instagrams: [search.instagram],
            reasons: search.name ? [] : ['Who is this?'],
        }
    }

    if (looksLikeAccountList(lines)) return unreadable('Too many people in this one')

    const emails = findEmails(text)
    const phones = findPhones(text)
    const profile = igProfile(lines)

    const instagrams = cleanHandles([
        ...(profile?.instagram ? [profile.instagram] : []),
        ...findInstagrams(text, emails),
    ])

    const { name, confident } = profile?.name
        ? { name: profile.name, confident: true }
        : guessName(text, { emails, phones, instagrams })

    // 3+ numbers or handles = a group chat / list, not one person
    if (phones.length >= 3 || instagrams.length >= 3) return unreadable('Too many people in this one')

    const hasContact = phones.length + instagrams.length > 0 // email isn't stored on meets
    if (!name && !hasContact) return unreadable('Nothing useful found')

    const reasons = []
    if (!name) reasons.push('Who is this?')
    else if (!confident) reasons.push('Is this right?')
    if (!hasContact) reasons.push('Add a way to reach them')
    if (phones.length > 1 || instagrams.length > 1) reasons.push('Several people?')

    return {
        status: reasons.length === 0 ? 'clean' : 'review',
        name,
        phones,
        instagrams,
        reasons,
    }
}

function unreadable(reason) {
    return { status: 'unreadable', name: '', phones: [], instagrams: [], reasons: [reason] }
}

function titleCase(s) {
    return s.toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, (m, p, c) => p + c.toUpperCase())
}

function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}