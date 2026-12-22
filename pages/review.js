import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { useStorage } from '../hooks/useStorage';
import { useAuth } from '../hooks/useAuth';
import { saveMeet, meetExists } from '../lib/db';
import { contactKeys } from '../lib/importMeets';
import { toast } from '../lib/toast';
import DevModeToggle from '../components/profile/DevModeToggle';
import { storageManager } from "../lib/storage/StorageManager";

import styles from '../styles/pages/Review.module.scss';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const LEAVE_MS = 500; // how long the card takes to fly off
const DONE_PAUSE_MS = 3200; // from tapping Save on the last card to going to Meets

// "Already in your Meets?" → "Already In Your Meets?"
const titleCase = (str) => str.replace(/(^|\s)(\S)/g, (_, sp, ch) => sp + ch.toUpperCase());

const ExpandIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
);

// ── DEV MODE: fake cards so every state can be checked without using up real reviews ──
const IS_DEV = process.env.NODE_ENV === 'development';

const DEV_THUMB = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 360">' +
    '<rect width="180" height="360" fill="#14141c"/>' +
    '<rect x="14" y="18" width="110" height="10" rx="5" fill="#3a3a48"/>' +
    '<circle cx="34" cy="62" r="18" fill="#2a2a36"/>' +
    '<rect x="62" y="52" width="90" height="8" rx="4" fill="#3a3a48"/>' +
    '<rect x="62" y="66" width="70" height="6" rx="3" fill="#2a2a36"/>' +
    '<rect x="14" y="100" width="150" height="6" rx="3" fill="#2a2a36"/>' +
    '<rect x="14" y="114" width="120" height="6" rx="3" fill="#2a2a36"/>' +
    '</svg>'
);

const devReview = (id, extra) => ({
    id, name: '', instagram: '', phone: '', about: '', event: 'Afrikaburn',
    reasons: ['Who is this?'], thumb: DEV_THUMB, ...extra,
});

const DEV_FILLER = [devReview('dev-a', {}), devReview('dev-b', {}), devReview('dev-c', {})];

const DEV_VIEWS = {
    whoIsThis: { idx: 0, review: devReview('dev-1', { instagram: 'foloowthispersom' }) },
    duplicate: {
        idx: 0,
        review: devReview('dev-2', { name: 'Mayer Seidman', instagram: 'mayerseidman', reasons: ['Already in your Meets?'] }),
        match: { name: 'Mayer Seidman', event: 'Kiez Burn' },
    },
    ready: { idx: 1, review: devReview('dev-3', { name: 'Jess Martin', phone: '555-201-3344' }) },
    lastCard: { idx: 2, review: devReview('dev-4', { name: 'Marco Ruiz', instagram: 'marco.ruiz' }) },
    allDone: { idx: 2, review: devReview('dev-5', { name: 'Marco Ruiz', instagram: 'marco.ruiz' }), done: true },
};

const REVIEW_DEV_OPTIONS = [
    { key: 'whoIsThis', label: 'Who Is This' },
    { key: 'duplicate', label: 'Already In Meets' },
    { key: 'ready', label: 'Ready To Save' },
    { key: 'lastCard', label: 'Last Card' },
    { key: 'allDone', label: 'All Done' },
];

const REVIEW_DEV_DEFAULT = { whoIsThis: false, duplicate: false, ready: false, lastCard: false, allDone: false };

// small icon inside the reason chip
const REASON_ICON = {
    'Who is this?': (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M9.6 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6v.4" />
            <circle cx="12" cy="17" r="0.6" fill="currentColor" />
        </svg>
    ),
    'Already in your Meets?': (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
        </svg>
    ),
};

// chip text for "found a name but no phone or Instagram" (parser says 'Add a way to reach them')
const REASON_LABEL = 'Add Their Contact Info';
const reasonText = (reason) => reason === 'Add a way to reach them' ? REASON_LABEL : titleCase(reason);

const toForm = (r) => ({
    name: r.name || '',
    instagram: r.instagram || r.instagrams?.[0] || '',
    phone: r.phone || r.phones?.[0] || '',
    event: r.event || '',
    about: r.about || '',
});

// same rule as everywhere: a name, plus a phone or an Instagram
const missingField = (f) =>
    !f.name.trim() ? 'name' :
    !f.phone.trim() && !f.instagram.trim() ? 'contact' :
    null;

export default function Review() {
    const router = useRouter();
    const { user } = useAuth();
    const { connections, addConnection } = useStorage();

    const [reviews, setReviews] = useState(null); // null = loading
    const [idx, setIdx] = useState(0);
    const [form, setForm] = useState(null);
    const [shake, setShake] = useState(null);     // 'name' | 'contact' to shake
    const [tried, setTried] = useState(false);    // Save tapped → show errors like Profile
    const [touched, setTouched] = useState({});   // fields you've typed in or cleared
    const [saved, setSaved] = useState(0);
    const [busy, setBusy] = useState(false);
    const [leaving, setLeaving] = useState(null);  // 'save' | 'skip' while the card flies off
    const [viewer, setViewer] = useState(false);   // full-size screenshot overlay
    const [viewerClosing, setViewerClosing] = useState(false);
    const closeViewer = () => {
        setViewerClosing(true);
        setTimeout(() => { setViewer(false); setViewerClosing(false); }, 180);
    };
    const [finished, setFinished] = useState(null); // { saved, height } once the last card is done
    const [doneFading, setDoneFading] = useState(false); // All Done card fades out before Meets
    const deckRef = useRef(null); // to make the All Done card as tall as the last Meet card
    const [showNote, setShowNote] = useState(false); // About opens from "+ Add a note"
    const [devMode, setDevMode] = useState(REVIEW_DEV_DEFAULT);

    // which dev view is on (only one at a time), or null
    const devKey = IS_DEV ? Object.keys(DEV_VIEWS).find(k => devMode[k]) || null : null;
    const dev = devKey ? DEV_VIEWS[devKey] : null;

    useEffect(() => {
        storageManager.getPendingReviews().then(list => {
            // nothing to review → Meets (in development, stay so the dev views can be used)
            if (!list.length && !IS_DEV) { router.replace('/meets'); return; }
            setReviews(list);
            if (list.length) setForm(toForm(list[0]));
        });
    }, []);

    // switching dev view → load its card; switching off → back to the real card
    useEffect(() => {
        setFinished(dev?.done ? { saved: 0 } : null);
        if (dev) setForm(toForm(dev.review));
        else if (reviews?.length) setForm(toForm(reviews[idx]));
        setLeaving(null);
        setShake(null);
        setTried(false);
        setTouched({});
        setShowNote(false);
    }, [devKey]);

    // all done → enjoy the moment, fade the card out, then on to Meets (dev views stay put)
    useEffect(() => {
        setDoneFading(false);
        if (!finished || devKey) return;
        const fade = setTimeout(() => setDoneFading(true), DONE_PAUSE_MS - 400);
        const go = setTimeout(() => {
            router.push('/meets');
            if (finished.saved) toast(`${plural(finished.saved, 'Meet')} Added`, { delay: 300 });
        }, DONE_PAUSE_MS);
        return () => { clearTimeout(fade); clearTimeout(go); };
    }, [finished]);

    // Esc closes the screenshot overlay
    useEffect(() => {
        if (!viewer) return;
        const onKey = (e) => e.key === 'Escape' && closeViewer();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [viewer]);

    const devPanel = IS_DEV && (
        <DevModeToggle
            devMode={devMode}
            setDevMode={(updated) => {
                const changedKey = Object.keys(updated).find(k => updated[k] !== devMode[k]);
                // one view at a time: turning one on turns the others off
                setDevMode({ ...REVIEW_DEV_DEFAULT, [changedKey]: updated[changedKey] });
            }}
            onClear={() => setDevMode(REVIEW_DEV_DEFAULT)}
            options={REVIEW_DEV_OPTIONS}
        />
    );

    if (!reviews) return null;
    if ((!dev && !reviews.length) || !form) return devPanel || null; // dev only: empty queue, panel still shows

    // what the screen shows: the dev view if one is on, otherwise the real queue
    const vReviews = dev ? DEV_FILLER.map((f, i) => (i === dev.idx ? dev.review : f)) : reviews;
    const vIdx = dev ? dev.idx : idx;
    const review = vReviews[vIdx];
    const total = vReviews.length;
    const reason = review.reasons?.[0];
    const isDuplicate = reason === 'Already in your Meets?';

    // the Meet this one looks like (for the duplicate card)
    const keys = contactKeys(review);
    const match = dev
        ? dev.match || null
        : isDuplicate ? connections.find(c => contactKeys(c).some(k => keys.includes(k))) : null;

    const set = (field) => (e) => {
        setForm(prev => ({ ...prev, [field]: e.target.value }));
        setTouched(prev => ({ ...prev, [field]: true }));
        if (shake === field || (shake === 'contact' && (field === 'phone' || field === 'instagram'))) setShake(null);
    };

    // the card flies off (save → up-right, skip → down-left), then the next one rises from behind
    const next = (savedNow) => {
        // dev views: play the fly-off, then bring the same card back (nothing saved, nowhere to go)
        if (dev) {
            setLeaving(savedNow ? 'save' : 'skip');
            if (vIdx + 1 >= total) {
                // Last Card view: play the real ending (All Done card underneath, card flies off on top)
                setFinished({ saved: savedNow ? 1 : 0, height: deckRef.current?.offsetHeight });
                setTimeout(() => setLeaving(null), LEAVE_MS);
                return;
            }
            setTimeout(() => {
                setLeaving(null);
                setForm(toForm(dev.review));
                setShowNote(false);
                setTried(false);
                setTouched({});
            }, LEAVE_MS + 250);
            return;
        }

        const savedTotal = saved + (savedNow ? 1 : 0);
        setSaved(savedTotal);
        setLeaving(savedNow ? 'save' : 'skip');
        const isLast = idx + 1 >= total;

        if (isLast) {
            // the All Done card is already underneath; the last Meet flies off on top of it
            setFinished({ saved: savedTotal, height: deckRef.current?.offsetHeight }); // the toast waits for Meets
            setTimeout(() => setLeaving(null), LEAVE_MS);
            return;
        }

        setTimeout(() => {
            setLeaving(null);
            setIdx(idx + 1);
            setForm(toForm(reviews[idx + 1]));
            setShowNote(false);
            setShake(null);
            setTried(false);
            setTouched({});
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, LEAVE_MS);
    };

    const handleSave = async () => {
        if (busy || leaving) return;
        const missing = missingField(form);
        if (missing) {
            setTried(true);
            setShake(null);
            requestAnimationFrame(() => setShake(missing)); // restart the shake every tap
            return;
        }
        if (dev) { next(true); return; }
        setBusy(true);
        const meet = {
            name: form.name.trim(),
            phone: form.phone.trim() || null,
            instagram: form.instagram.trim().replace(/^@/, '') || null,
            about: form.about.trim() || null,
            photo: null,
            connectedUserId: null,
            event: form.event || null,
            scannedAt: review.scannedAt || new Date().toISOString(),
            qrData: null,
            location: null,
        };
        try {
            await addConnection(meet);
            if (user && !(await meetExists(user.id, meet))) await saveMeet(user.id, meet);
            await storageManager.removePendingReview(review.id);
            next(true);
        } finally {
            setBusy(false);
        }
    };

    const handleSkip = async () => {
        if (busy || leaving) return;
        if (dev) { next(false); return; }
        await storageManager.removePendingReview(review.id);
        next(false);
    };

    // same errors as Profile: red field + message, only after Save was tapped
    // like Profile: error as soon as you empty a field you've touched, or when you tap Save
    const nameError = (tried || touched.name) && !form.name.trim();
    const contactError = (tried || touched.phone || touched.instagram) && !form.phone.trim() && !form.instagram.trim();

    const input = (name, placeholder, hasError, shakeKey, props = {}) => (
        <input
            className={[
                styles.input,
                hasError ? styles.error : '',
                shake === shakeKey ? styles.shake : '',
            ].join(' ')}
            value={form[name]}
            onChange={set(name)}
            placeholder={placeholder}
            {...props}
        />
    );

    // the Meet card (also used flying off over the All Done card at the end)
    const cardEl = (
        <div
            key={review.id}
            className={[
                styles.card,
                leaving === 'save' ? styles.leaveSave : '',
                leaving === 'skip' ? styles.leaveSkip : '',
            ].join(' ')}
        >
            <div className={styles.head}>
                {review.thumb && (
                    <button
                        type="button"
                        className={styles.thumbBtn}
                        onClick={() => setViewer(true)}
                        aria-label="See the screenshot"
                    >
                        <img src={review.thumb} alt="" className={styles.thumb} />
                        <span className={styles.expand}><ExpandIcon /></span>
                    </button>
                )}
                <div className={styles.why}>
                    {reason && (
                        <span className={styles.chip}>
                            {REASON_ICON[reason]}
                            {reasonText(reason)}
                        </span>
                    )}
                    {match ? (
                        // duplicate: the Meet you already have, and where you have it from
                        <p className={styles.match}>
                            {match.name}
                            {match.event && <><span className={styles.divider}>|</span>{match.event}</>}
                        </p>
                    ) : (
                        form.event && <p className={styles.eventLine}>{form.event}</p>
                    )}
                </div>
            </div>

            <div className={styles.fields}>
                <label className={styles.field}>
                    <span className={styles.label}>Name<span className={styles.required}>*</span></span>
                    {input('name', "What's their name?", nameError, 'name')}
                    {nameError && <span className={styles.errorMessage}>Name required :)</span>}
                </label>

                <label className={styles.field}>
                    <span className={styles.label}>Phone</span>
                    {input('phone', 'What are their digits?', contactError, 'contact', { type: 'tel', inputMode: 'tel' })}
                </label>

                <div className={`${styles.orDivider} ${contactError ? styles.orDividerError : ''}`}>
                    <span>Or</span>
                </div>

                <label className={styles.field}>
                    <span className={styles.label}>Instagram</span>
                    {input('instagram', "What's their handle?", contactError, 'contact', { autoCapitalize: 'none', autoCorrect: 'off' })}
                    {contactError && <span className={styles.errorMessage}>Add a phone or Instagram :)</span>}
                </label>

                {showNote || form.about ? (
                    <label className={styles.field}>
                        <span className={styles.label}>About</span>
                        <textarea
                            className={`${styles.input} ${styles.textarea}`}
                            value={form.about}
                            onChange={set('about')}
                            placeholder="Where you met, what you talked about"
                            rows={2}
                            autoFocus={showNote && !form.about}
                        />
                    </label>
                ) : (
                    <button type="button" className={styles.addNote} onClick={() => setShowNote(true)}>
                        + Add a note
                    </button>
                )}
            </div>
        </div>
    );

    // the bar shows cards you've FINISHED; it grows as each card flies off
    const doneCount = finished ? total : vIdx + (leaving ? 1 : 0);

    return (
        <div className={styles.screen}>
        {devPanel}
        <div className={styles.page}>
            <h1 className={styles.title}>Review Meets</h1>
            <div className={styles.progressHead}>
                <span className={styles.counter}>{vIdx + 1} of {total}</span>
                <div className={styles.bar}>
                    <span className={styles.barFill} style={{ width: `${(doneCount / total) * 100}%` }} />
                </div>
            </div>

            {finished ? (
                // all reviewed: the All Done card was underneath; the last card flies off on top of it
                <div className={styles.deck}>
                <div
                    className={`${styles.doneCard} ${doneFading ? styles.doneFading : ''}`}
                    // same height as the last Meet card (deck height minus its 6px top padding)
                    style={finished.height ? { minHeight: finished.height - 6 } : undefined}
                >
                    <span className={styles.doneCheck}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                        {[...Array(14)].map((_, i) => (
                            <span key={i} className={styles.doneSpark} style={{ '--a': `${(i * 360) / 14}deg` }} />
                        ))}
                    </span>
                    <h2 className={styles.doneTitle}>All Done!</h2>
                </div>
                {leaving && <div className={styles.flyOver}>{cardEl}</div>}
                </div>
            ) : (
            <>
            <div className={styles.deck} ref={deckRef}>
                {/* always something underneath: the next Meet, or the All Done card under the last one */}
                <div className={styles.peek} />

                {cardEl}
            </div>

            <button
                type="button"
                className={`${styles.saveBtn} ${missingField(form) ? styles.saveBtnWaiting : ''}`}
                onClick={handleSave}
            >
                {busy ? 'Saving…' : isDuplicate ? 'Save Anyway' : 'Save Meet'}
            </button>
            <button type="button" className={styles.skipLink} onClick={handleSkip}>
                Not Saving This One
            </button>
            </>
            )}

            {/* full-size screenshot: tap anywhere or Esc to close; phones also get an X */}
            {viewer && review.thumb && (
                <div
                    className={`${styles.viewer} ${viewerClosing ? styles.viewerClosing : ''}`}
                    onClick={closeViewer}
                    role="dialog"
                    aria-label="Screenshot"
                >
                    <button type="button" className={styles.viewerClose} aria-label="Close">✕</button>
                    <img src={review.thumb} alt="" className={styles.viewerImg} />
                </div>
            )}
        </div>
        </div>
    );
}