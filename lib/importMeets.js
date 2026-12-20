// ══════════════════════════════════════════════════════════════
// lib/importMeets.js
// Saves the results of an Upload (chaos import), one screenshot at a time:
//   CLEAN      → saved as a meet (unless that person is already in Meets)
//   REVIEW     → into the pending-review queue (orange card on Meets)
//   UNREADABLE → skipped
// "Already in your Meets?" = same phone (last 10 digits) or same Instagram
// as someone already saved — names are ignored on purpose.
// ══════════════════════════════════════════════════════════════

import { storageManager } from './storage/StorageManager';
import { saveMeet, meetExists } from './db';
import { shrinkImage } from './readScreenshots';

const ALREADY = 'Already in your Meets?';

const last10 = (s) => (s || '').replace(/\D/g, '').slice(-10);
const handle = (s) => (s || '').toLowerCase().replace(/^@/, '');

export function contactKeys(c) {
    return [
        c.phone && last10(c.phone) && 'p:' + last10(c.phone),
        c.instagram && 'i:' + handle(c.instagram),
    ].filter(Boolean);
}

// same fields as a scanned meet, so it shows and syncs the same way
function toMeet(r, event) {
    return {
        name: r.name || '',
        phone: r.phones?.[0] || null,
        instagram: r.instagrams?.[0] || null,
        about: null,
        photo: null,
        connectedUserId: null,
        event,
        scannedAt: new Date().toISOString(),
        qrData: null,
        location: null,
    };
}

export async function saveImportResults(results, files, { event, connections = [], addConnection, user }) {
    const seen = new Set(connections.flatMap(contactKeys));
    // people already waiting in the review queue — don't queue them twice
    const pending = await storageManager.getPendingReviews();
    const pendingKeys = new Set(pending.flatMap(contactKeys));
    let added = 0;
    let toReview = 0;
    let skipped = 0;
    const outcomes = []; // per screenshot: 'added' | 'review' | 'skipped'

    for (let i = 0; i < results.length; i++) {
        const r = results[i];
        if (!r || r.status === 'unreadable') { skipped++; outcomes[i] = 'skipped'; continue; }

        const meet = toMeet(r, event);
        const keys = contactKeys(meet);
        let already = keys.some(k => seen.has(k));

        // CLEAN and new → save it as a meet
        if (r.status === 'clean' && !already) {
            const ok = await addConnection(meet);
            if (ok) {
                added++;
                outcomes[i] = 'added';
                keys.forEach(k => seen.add(k));
                if (user) {
                    try {
                        const exists = await meetExists(user.id, meet);
                        if (!exists) {
                            saveMeet(user.id, meet).catch(err => console.error('Failed to sync meet to Supabase:', err));
                        }
                    } catch (err) {
                        console.error('Supabase check failed:', err);
                    }
                }
                continue;
            }
            already = true; // addConnection said no → it's already there
        }

        // everything else → review queue
        const reasons = already
            ? [ALREADY, ...(r.reasons || []).filter(x => x !== ALREADY)]
            : (r.reasons || []);
        // already in the review queue from an earlier upload → don't add it again
        if (keys.some(k => pendingKeys.has(k))) {
            toReview++;
            outcomes[i] = 'review';
            continue;
        }
        let thumb = null;
        try {
            thumb = await shrinkImage(files[i], 500); // small copy for the review card
        } catch {}

        await storageManager.addPendingReview({
            ...meet,
            phones: r.phones || [],
            instagrams: r.instagrams || [],
            reasons,
            ocrText: r.text || '',
            thumb,
            createdAt: Date.now(),
        });
        keys.forEach(k => seen.add(k)); // a 2nd screenshot of the same person also gets flagged
        toReview++;
        outcomes[i] = 'review';
    }

    return { added, toReview, skipped, outcomes };
}