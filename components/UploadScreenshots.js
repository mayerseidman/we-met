import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import EventDropdown from './EventDropdown';
import EventDrawer from './EventDrawer';
import { useStorage } from '../hooks/useStorage';
import { useAuth } from '../hooks/useAuth';
import { readScreenshots } from '../lib/readScreenshots';
import { saveImportResults } from '../lib/importMeets';
import { toast } from '../lib/toast';
import showStyles from '../styles/components/ShowQR.module.scss'; // same event block as Show
import styles from '../styles/components/UploadScreenshots.module.scss';

// Remix filled-circle icons; viewBox cropped to the circle so it fills the badge
const icon = (d) => (
    <svg viewBox="2 2 20 20" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
);
const BADGE = {
    clean: icon('M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22ZM17.4571 9.45711L11 15.9142L6.79289 11.7071L8.20711 10.2929L11 13.0858L16.0429 8.04289L17.4571 9.45711Z'),
    review: icon('M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM11 15V17H13V15H11ZM11 7V13H13V7H11Z'),
    // couldn't reach the reader (offline / OCR limit) — nothing wrong with the screenshot
    failed: (
        <svg viewBox="2 2 20 20" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="currentColor" />
            <path d="M16.2 10.2A4.6 4.6 0 1 0 16.6 13.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            <path d="M16.8 7v3.4h-3.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    ),
    unreadable: icon('M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 10.5858L9.17157 7.75736L7.75736 9.17157L10.5858 12L7.75736 14.8284L9.17157 16.2426L12 13.4142L14.8284 16.2426L16.2426 14.8284L13.4142 12L16.2426 9.17157L14.8284 7.75736L12 10.5858Z'),
};
const KEY_LABEL = { clean: 'Ready to Add', review: 'Needs Review', unreadable: "Unreadable" };
const KEY_LABEL_DONE = { ...KEY_LABEL, clean: 'Added' }; // after saving
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ── DEV MODE: fake states so every screen can be checked without real screenshots ──
const DEV_THUMB = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160">' +
    '<rect width="90" height="160" fill="#14141c"/>' +
    '<rect x="10" y="14" width="50" height="6" rx="3" fill="#3a3a48"/>' +
    '<rect x="10" y="28" width="70" height="4" rx="2" fill="#2a2a36"/>' +
    '<rect x="10" y="38" width="60" height="4" rx="2" fill="#2a2a36"/>' +
    '<rect x="10" y="48" width="66" height="4" rx="2" fill="#2a2a36"/>' +
    '</svg>'
);
const DEV_FILES = [0, 1, 2, 3].map(i => ({ file: null, url: `${DEV_THUMB}#${i}` }));
const DEV_VIEWS = {
    picked: { phase: 'idle', results: [] },
    reading: {
        phase: 'reading',
        results: [{ state: 'clean' }, { state: 'review' }, { state: 'reading' }, { state: 'waiting' }],
    },
    someReview: {
        phase: 'done',
        results: [{ state: 'clean' }, { state: 'review' }, { state: 'review' }, { state: 'unreadable' }],
        summary: { added: 1, toReview: 2, skipped: 1 },
    },
    couldntRead: {
        phase: 'done',
        results: [{ state: 'clean' }, { state: 'review' }, { state: 'failed' }, { state: 'failed' }],
        summary: { added: 1, toReview: 1, skipped: 0, failed: [2, 3] },
    },
    allUnreadable: {
        phase: 'idle',
        results: [0, 1, 2, 3].map(() => ({ state: 'unreadable' })),
        error: "No name or number found in these"
    },
};

export default function UploadScreenshots({
    selectedEvent,
    isMobile,
    showEventDrawer,
    onEventChange,
    onDropdownToggle,
    onOpenDrawer,
    onCloseDrawer,
    devMode = {},
}) {
    const router = useRouter();
    const { user } = useAuth();
    const { connections, addConnection } = useStorage();

    const inputRef = useRef(null);
    const [files, setFiles] = useState([]);     // [{ file, url }]
    const [results, setResults] = useState([]); // per screenshot: { state, ...parsed }
    const [phase, setPhase] = useState('idle'); // idle | reading | saving | done
    const [error, setError] = useState(null);
    const [summary, setSummary] = useState(null); // { added, toReview, skipped, failed: [indexes] } when done

    // which dev view is on (only one at a time), or null
    const devKey = Object.keys(DEV_VIEWS).find(k => devMode[k]) || null;
    const dev = devKey ? DEV_VIEWS[devKey] : null;

    // what the screen shows: the dev view if one is on, otherwise the real state
    const vFiles = dev ? DEV_FILES : files;
    const vResults = dev ? dev.results : results;
    const vPhase = dev ? dev.phase : phase;
    const vError = dev ? (dev.error || null) : error;
    const vSummary = dev ? (dev.summary || null) : summary;

    const busy = vPhase === 'reading' || vPhase === 'saving';

    // free the thumbnail previews when the selection changes or the page closes
    useEffect(() => () => files.forEach(f => URL.revokeObjectURL(f.url)), [files]);

    const openPicker = () => {
        if (dev) return;
        inputRef.current?.click();
    };

    const handlePick = (e) => {
        const picked = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'));
        setFiles(picked.map(file => ({ file, url: URL.createObjectURL(file) })));
        setResults([]);
        setSummary(null);
        setError(null);
        setPhase('idle');
        e.target.value = ''; // so picking the same files again still works
    };

    // reads + saves a set of screenshots. First run: all of them.
    // "Try Again": only the ones that failed, adding to the earlier counts.
    const runBatch = async (idxs, prev = null) => {
        setError(null);
        setPhase('reading');
        setResults(prevR => {
            const next = idxs.length === files.length && !prev ? files.map(() => null) : [...prevR];
            idxs.forEach(i => { next[i] = { state: 'waiting' }; });
            return next;
        });

        const setOne = (i, value) =>
            setResults(prevR => { const next = [...prevR]; next[i] = value; return next; });

        const read = await readScreenshots(idxs.map(i => files[i].file), {
            onStart: (k) => setOne(idxs[k], { state: 'reading' }),
            onDone: (k, r) => setOne(idxs[k], { state: r.status, ...r }),
        });

        // couldn't reach the reader for these → keep them for "Try Again"
        const failed = idxs.filter((_, k) => read[k].status === 'failed');
        const ok = read.map((_, k) => k).filter(k => read[k].status !== 'failed');

        let added = 0, toReview = 0, skipped = 0;
        if (ok.length) {
            setPhase('saving');
            const res = await saveImportResults(
                ok.map(k => read[k]),
                ok.map(k => files[idxs[k]].file),
                { event: selectedEvent, connections, addConnection, user },
            );
            ({ added, toReview, skipped } = res);

            // a ✓ that turned out to be already in Meets → show it as ! too
            setResults(prevR => {
                const next = [...prevR];
                res.outcomes.forEach((o, j) => {
                    const i = idxs[ok[j]];
                    if (o === 'review' && next[i]) next[i] = { ...next[i], state: 'review' };
                });
                return next;
            });
        }

        const total = {
            added: (prev?.added || 0) + added,
            toReview: (prev?.toReview || 0) + toReview,
            skipped: (prev?.skipped || 0) + skipped,
            failed,
        };

        // everything was read and none had a name or number → stay here and say so
        if (!failed.length && !total.added && !total.toReview) {
            setPhase('idle');
            setError('No name or number found in these.');
            return;
        }

        setSummary(total);
        setPhase('done'); // the key animates (✓ bursts, ! pulses)

        // all read, nothing to review → let the ✓ burst play, then on to Meets
        if (!failed.length && total.toReview === 0) {
            const parts = [`${plural(total.added, 'Meet')} Added`];
            if (total.skipped) parts.push(`${total.skipped} Unreadable`);
            setTimeout(() => {
                router.push('/meets');
                toast(parts.join(' · '), { delay: 400 });
            }, 1000);
        }
        // some couldn't be read → button turns into "Try The N Again"
        // some need review → button turns into "Review Now"
    };

    const handleStart = () => {
        if (dev || busy || vPhase === 'done') return; // ignore taps while it's working (and in dev views)
        runBatch(files.map((_, i) => i));
    };

    const handleRetry = () => {
        if (dev || busy) return;
        runBatch(summary.failed, summary);
    };

    const n = vFiles.length;
    const done = vResults.filter(r => ['clean', 'review', 'unreadable', 'failed'].includes(r?.state)).length;
    const count = (s) => vResults.filter(r => r?.state === s).length;
    const progress = n ? Math.round((done / n) * 100) : 0;

    const allUnreadable = !!vError; // only set when nothing could be read
    const keyLabels = vPhase === 'done' ? KEY_LABEL_DONE : KEY_LABEL;

    const failedCount = vSummary?.failed?.length || 0;
    // why they didn't go through: limit beats offline beats anything else
    const failCodes = (vSummary?.failed || []).map(i => vResults[i]?.failCode);
    const failWhy =
        failCodes.includes('limit') ? 'limit' :
        failCodes.includes('offline') || (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' :
        'other';
    const hasRetry = vPhase === 'done' && failedCount > 0;             // some couldn't be read right now
    const hasReview = vPhase === 'done' && !hasRetry && vSummary?.toReview > 0;
    const leaving = vPhase === 'done' && !hasRetry && !hasReview;      // all added, heading to Meets

    const buttonText =
        vPhase === 'reading' ? `Reading ${done} of ${n}…` :
        hasRetry ? (failedCount === n ? 'Try Again' : `Try The ${failedCount} Again`) :
        vPhase === 'saving' ? 'Saving…' :
        leaving ? 'Opening Meets…' :
        hasReview ? 'Review Now' :
        allUnreadable ? 'Try Others' :
        'Add Meets';

    return (
        <div className={styles.upload}>
            <p className={styles.subtitle}>
                Met people at a festival and have a pile of screenshots (texts, notes, Instagram)? Turn those into Meets!
            </p>

            <div className={showStyles.eventSection}>
                <label className={showStyles.eventLabel}>Event</label>
                <EventDropdown
                    selectedEvent={selectedEvent}
                    onEventChange={onEventChange}
                    onDropdownToggle={onDropdownToggle}
                    onOpenDrawer={isMobile ? onOpenDrawer : undefined}
                />
            </div>

            <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={handlePick} />

            {n === 0 ? (
                <button type="button" className={styles.primaryBtn} onClick={openPicker}>
                    Choose Screenshots
                </button>
            ) : (
                <>
                    <div className={styles.pickedSection}>
                        <div className={styles.pickedRow}>
                            <span className={showStyles.eventLabel}>Screenshots ({n})</span>
                            {vPhase === 'idle' && (
                                <button type="button" className={styles.pickAgain} onClick={openPicker}>
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width={14} height={14} aria-hidden="true">
                                        <path d="M16.0503 12.0498L21 16.9996L16.0503 21.9493L14.636 20.5351L17.172 17.9988L4 17.9996V15.9996L17.172 15.9988L14.636 13.464L16.0503 12.0498ZM7.94975 2.0498L9.36396 3.46402L6.828 5.9988L20 5.99955V7.99955L6.828 7.9988L9.36396 10.5351L7.94975 11.9493L3 6.99955L7.94975 2.0498Z" />
                                    </svg>
                                    Change
                                </button>
                            )}
                        </div>

                        {/* Key: shows from the moment reading starts, counts up live; it's also the summary */}
                        {vResults.length > 0 && (
                            <div className={`${styles.keyTiles} ${vPhase === 'done' ? styles.keyDone : ''}`}>
                                {['clean', 'review', 'unreadable'].map(s => (
                                    <div
                                        key={s}
                                        className={[
                                            styles.keyTile,
                                            count(s) === 0 ? styles.keyTileEmpty : '',
                                        ].join(' ')}
                                    >
                                        <div className={styles.keyTop}>
                                            <span className={`${styles.badge} ${styles.badgeSm} ${styles[s]}`}>
                                                {BADGE[s]}
                                                {s === 'clean' && [...Array(12)].map((_, i) => (
                                                    <span key={i} className={styles.spark} style={{ '--a': `${i * 30}deg` }} />
                                                ))}
                                            </span>
                                            <span className={styles.keyCount}>{count(s)}</span>
                                        </div>
                                        <div className={styles.keySub}>{keyLabels[s]}</div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className={styles.grid}>
                            {vFiles.map((f, i) => {
                                const st = vResults[i]?.state;
                                const waiting = st === 'waiting' || st === 'reading';
                                return (
                                    <div key={f.url} className={`${styles.thumbWrap} ${waiting ? styles.thumbBusy : ''}`}>
                                        <img src={f.url} alt="" className={styles.thumb} />
                                        {waiting && <span className={styles.spinner} />}
                                        {BADGE[st] && <span className={`${styles.badge} ${styles[st]}`}>{BADGE[st]}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* One button the whole way: Add Meets → Reading… → Saving… → Review Now.
                        While working it looks inactive and the orange fills back in as progress. */}
                    <div className={styles.endBox}>
                        {allUnreadable && (
                            <p className={styles.hint}>
                                <span className={`${styles.badge} ${styles.badgeSm} ${styles.unreadable} ${styles.hintIcon}`}>
                                    {BADGE.unreadable}
                                </span>
                                {vError}
                            </p>
                        )}
                        {hasRetry && (
                            <p className={styles.hint}>
                                <span className={`${styles.badge} ${styles.badgeSm} ${styles.failed} ${styles.hintIcon}`}>
                                    {BADGE.failed}
                                </span>
                                {failWhy === 'limit' ? 'Daily limit reached. Try again tomorrow.' :
                                 failWhy === 'offline' ? "You're offline. Try again once you're connected." :
                                 failedCount === n ? "These didn't go through. Try again later." :
                                 `${failedCount} didn't go through. Try again later.`}
                            </p>
                        )}
                        <button
                            type="button"
                            className={[
                                styles.primaryBtn,
                                styles.addBtn,
                                busy || leaving ? styles.addBtnBusy : '',
                                hasReview ? styles.addBtnReady : '',
                            ].join(' ')}
                            style={{ '--progress': `${vPhase === 'reading' ? progress : 100}%` }}
                            onClick={
                                hasRetry ? handleRetry :
                                hasReview ? () => !dev && router.push('/review') :
                                allUnreadable ? openPicker :
                                handleStart
                            }
                            aria-live="polite"
                        >
                            <span
                                key={buttonText}
                                className={hasReview || hasRetry || leaving ? styles.btnTextIn : ''}
                            >
                                {buttonText}
                            </span>
                        </button>
                        {(hasReview || hasRetry) && (
                            <button type="button" className={styles.laterLink} onClick={() => !dev && router.push('/meets')}>
                                Later
                            </button>
                        )}
                    </div>
                </>
            )}

            {showEventDrawer && (
                <EventDrawer
                    selectedEvent={selectedEvent}
                    onSelect={onEventChange}
                    onClose={onCloseDrawer}
                    onOpenDrawer={onOpenDrawer}
                />
            )}
        </div>
    );
}