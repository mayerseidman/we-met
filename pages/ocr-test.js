// ══════════════════════════════════════════════════════════════
// pages/ocr-test.js — DEV ONLY test page for chaos import
// Drop screenshots → see raw OCR text, what we parsed, clean / review / unreadable.
// Remove (or hide) before launch.
// ══════════════════════════════════════════════════════════════

import { useState } from 'react'
import { parseContact } from '../lib/parseContact'

// OCR.space free tier caps files at 1 MB, so shrink before sending
async function shrinkImage(file, maxSide = 1600) {
    const url = URL.createObjectURL(file)
    const img = await new Promise((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = reject
        i.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(url)

    let quality = 0.85
    let dataUrl = canvas.toDataURL('image/jpeg', quality)
    while (dataUrl.length * 0.75 > 950_000 && quality > 0.4) {
        quality -= 0.1
        dataUrl = canvas.toDataURL('image/jpeg', quality)
    }
    return dataUrl
}

const STATUS_STYLE = {
    clean: { background: '#DFF5E8', color: '#0F5132', label: 'CLEAN — auto-save' },
    review: { background: '#FFE3CC', color: '#7A3B00', label: 'REVIEW' },
    unreadable: { background: '#EEE', color: '#555', label: 'UNREADABLE — skip' },
    error: { background: '#FDE2E2', color: '#8A1C1C', label: 'ERROR' },
    pending: { background: '#F2F2F2', color: '#555', label: 'Reading…' },
}

export default function OcrTest() {
    const [engine, setEngine] = useState('2')
    const [items, setItems] = useState([])

    const handleFiles = async (e) => {
        const files = Array.from(e.target.files || [])
        e.target.value = ''
        for (const file of files) {
            const id = `${file.name}-${Date.now()}-${Math.random()}`
            setItems(prev => [...prev, { id, name: file.name, status: 'pending' }])
            try {
                const image = await shrinkImage(file)
                setItems(prev => prev.map(it => it.id === id ? { ...it, image } : it))
                const t0 = performance.now()
                const r = await fetch('/api/ocr', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ image, engine }),
                })
                const data = await r.json()
                const ms = Math.round(performance.now() - t0)
                if (!r.ok) throw new Error(data.error || 'OCR failed')
                const parsed = parseContact(data.text)
                setItems(prev => prev.map(it => it.id === id ? { ...it, text: data.text, parsed, ms, status: parsed.status } : it))
            } catch (err) {
                setItems(prev => prev.map(it => it.id === id ? { ...it, status: 'error', error: err.message } : it))
            }
        }
    }

    const counts = items.reduce((acc, it) => ({ ...acc, [it.status]: (acc[it.status] || 0) + 1 }), {})

    return (
        <div style={{ maxWidth: 900, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif', color: '#111', paddingBottom: 120 }}>
            <h1 style={{ margin: '0 0 8px' }}>OCR Test (dev only)</h1>
            <p style={{ margin: '0 0 16px', color: '#555' }}>
                Pick screenshots. Each one goes through OCR.space, then our parser.
            </p>

            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
                <label style={{ fontWeight: 600 }}>
                    Engine{' '}
                    <select value={engine} onChange={e => setEngine(e.target.value)}>
                        <option value="1">1 (fast)</option>
                        <option value="2">2 (better for screenshots)</option>
                        <option value="3">3 (newest)</option>
                    </select>
                </label>
                <input type="file" accept="image/*" multiple onChange={handleFiles} />
                {items.length > 0 && (
                    <button type="button" onClick={() => setItems([])}>Clear</button>
                )}
            </div>

            {items.length > 0 && (
                <p style={{ margin: '0 0 16px', fontWeight: 600 }}>
                    {items.length} total · {counts.clean || 0} clean · {counts.review || 0} review · {counts.unreadable || 0} unreadable · {counts.error || 0} errors
                </p>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {items.map(it => {
                    const st = STATUS_STYLE[it.status] || STATUS_STYLE.pending
                    const p = it.parsed
                    return (
                        <div key={it.id} style={{ border: '1.5px solid #111', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
                            <div style={{ padding: '8px 12px', background: st.background, color: st.color, fontWeight: 700, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                                <span>{it.name} — {st.label}</span>
                                <span style={{ fontWeight: 400 }}>
                                    {p?.reasons?.join(' · ')}{it.ms ? ` · ${it.ms} ms` : ''}{it.error ? ` · ${it.error}` : ''}
                                </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr) minmax(0, 1fr)', gap: 12, padding: 12 }}>
                                <div>{it.image && <img src={it.image} alt="" style={{ width: '100%', borderRadius: 4, border: '1px solid #ddd' }} />}</div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#666', marginBottom: 4 }}>WHAT WE READ</div>
                                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12, background: '#F4F4F4', padding: 8, borderRadius: 6, maxHeight: 220, overflow: 'auto' }}>{it.text || '—'}</pre>
                                </div>
                                <div style={{ fontSize: 14, lineHeight: 1.7 }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#666', marginBottom: 4 }}>WHAT WE PULLED OUT</div>
                                    <div><strong>Name:</strong> {p?.name || '—'}</div>
                                    <div><strong>Phone:</strong> {p?.phones?.join(', ') || '—'}</div>
                                    <div><strong>Instagram:</strong> {p?.instagrams?.map(h => '@' + h).join(', ') || '—'}</div>
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}