// ══════════════════════════════════════════════════════════════
// lib/readScreenshots.js
// Shrinks each screenshot, sends it to /api/ocr (3 at a time),
// runs the text through parseContact. Retries a failed OCR once.
//
// Two different "no result" outcomes:
//  - unreadable: we got the text, but no name/number in it (or the image won't open)
//  - failed:     we couldn't reach the reader. Nothing wrong with the screenshot →
//                can be tried again. failCode says why: 'offline' | 'limit' | 'unavailable'
// ══════════════════════════════════════════════════════════════

import { parseContact } from './parseContact';

const MAX_SIDE = 2000;        // long side in px — keeps small text readable
const MAX_BYTES = 950 * 1024; // OCR.space free tier limit is ~1 MB

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not open image')); };
        img.src = url;
    });
}

// maxSide: 2000 for OCR, smaller (e.g. 500) for review-card thumbnails
export async function shrinkImage(file, maxSide = MAX_SIDE) {
    const img = await loadImage(file);
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // PNGs with transparency would turn black as JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // lower the quality until it's under the size limit
    let quality = 0.85;
    let dataUrl;
    do {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
        quality -= 0.15;
    } while (dataUrl.length * 0.75 > MAX_BYTES && quality > 0.3);
    return dataUrl;
}

// error.code: 'offline' | 'limit' | 'unavailable'
const fail = (message, code) => Object.assign(new Error(message), { code });

async function ocr(dataUrl) {
    let r;
    try {
        r = await fetch('/api/ocr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: dataUrl }),
        });
    } catch {
        // the request never left the phone → no connection
        throw fail('No connection', 'offline');
    }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(data.error || `OCR failed (${r.status})`, data.code || 'unavailable');
    return data.text || '';
}

const empty = (status, reason, failCode) => ({ status, name: '', phones: [], instagrams: [], reasons: [reason], failCode });

async function readOne(file) {
    let dataUrl;
    try {
        dataUrl = await shrinkImage(file);
    } catch {
        return empty('unreadable', 'Could not open image'); // the file itself is the problem
    }

    let text;
    try {
        text = await ocr(dataUrl);
    } catch (first) {
        // couldn't reach the reader → "failed" (can be tried again), with why
        if (first.code === 'limit' || first.code === 'offline') {
            return empty('failed', first.message, first.code); // retrying now won't help
        }
        try {
            text = await ocr(dataUrl); // one retry
        } catch (err) {
            return empty('failed', err.message || 'Could not reach the reader', err.code || 'unavailable');
        }
    }
    return { ...parseContact(text), text };
}

// onStart(i) when a screenshot starts, onDone(i, result) when it finishes
export async function readScreenshots(files, { onStart, onDone, concurrency = 3 } = {}) {
    const results = new Array(files.length);
    let next = 0;

    const worker = async () => {
        while (next < files.length) {
            const i = next++;
            onStart?.(i);
            try {
                results[i] = await readOne(files[i]);
            } catch (err) {
                results[i] = empty('unreadable', err.message || 'Could not read');
            }
            onDone?.(i, results[i]);
        }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
    return results;
}