// ══════════════════════════════════════════════════════════════
// pages/api/ocr.js
// Sends one image to OCR.space and returns the raw text.
// The API key stays on the server (OCR_SPACE_API_KEY in .env.local / Vercel).
//
// Errors come back with a code so the app can say the right thing:
//   code 'limit'       → OCR.space daily/monthly limit hit (try tomorrow)
//   code 'unavailable' → anything else on the OCR side (try later)
// ══════════════════════════════════════════════════════════════

export const config = {
    api: { bodyParser: { sizeLimit: '4mb' } },
}

// OCR.space's limit message looks like:
// "You may only perform this action upto maximum 500 number of times within 86400 seconds"
const LIMIT_RE = /maximum\s+\d+\s+number of times|rate limit|limit (reached|exceeded)|too many requests/i

export default async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

    const apiKey = process.env.OCR_SPACE_API_KEY
    if (!apiKey) return res.status(500).json({ error: 'Missing OCR_SPACE_API_KEY', code: 'unavailable' })

    const { image, engine = '2' } = req.body || {}
    if (!image || !image.startsWith('data:image/')) {
        return res.status(400).json({ error: 'Send { image: "data:image/...;base64,..." }' })
    }

    try {
        const form = new URLSearchParams()
        form.append('base64Image', image)
        form.append('OCREngine', String(engine))
        form.append('scale', 'true')
        form.append('detectOrientation', 'true')
        form.append('isOverlayRequired', 'false')

        const r = await fetch('https://api.ocr.space/parse/image', {
            method: 'POST',
            headers: { apikey: apiKey, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
        })

        // the limit reply isn't always JSON, so read it as text first
        const raw = await r.text()
        let data = null
        try { data = JSON.parse(raw) } catch { /* not JSON */ }

        const errText = data
            ? (Array.isArray(data.ErrorMessage) ? data.ErrorMessage.join(' ') : data.ErrorMessage) || ''
            : raw

        // (a 403 can also mean a bad API key, so only call it the limit when the message says so)
        if (r.status === 429 || LIMIT_RE.test(errText) || (typeof data === 'string' && LIMIT_RE.test(data))) {
            return res.status(429).json({ error: 'OCR limit reached', code: 'limit' })
        }

        if (!data || typeof data !== 'object') {
            return res.status(502).json({ error: 'Unexpected reply from OCR.space', code: 'unavailable' })
        }

        if (data.IsErroredOnProcessing) {
            return res.status(502).json({ error: errText || 'OCR failed', code: 'unavailable' })
        }

        const text = (data.ParsedResults || []).map(p => p.ParsedText || '').join('\n').trim()
        return res.status(200).json({ text })
    } catch (err) {
        console.error('OCR request failed:', err)
        return res.status(502).json({ error: 'Could not reach OCR.space', code: 'unavailable' })
    }
}