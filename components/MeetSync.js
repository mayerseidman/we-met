import { useEffect, useRef, useState } from 'react';
import { useStorage } from '../hooks/useStorage';
import { syncPendingMeets } from '../lib/db';

// Invisible helper: pushes offline-scanned meets to Supabase
// when the app opens and whenever the device comes back online.
// TEMP: shows a green status strip at the top — remove before launch.
export default function MeetSync({ user }) {
    const { connections, isReady } = useStorage();
    const connectionsRef = useRef(connections);
    const runningRef = useRef(false);
    const [status, setStatus] = useState('waiting');

    useEffect(() => { connectionsRef.current = connections }, [connections]);

    useEffect(() => {
        if (!user || !isReady) return;
        const run = async () => {
            if (runningRef.current) return;
            if (!navigator.onLine) { setStatus('offline, will retry'); return; }
            runningRef.current = true;
            setStatus(`checking ${connectionsRef.current.length} local meets…`);
            try {
                const n = await syncPendingMeets(user.id, connectionsRef.current);
                setStatus(`done, uploaded ${n} (local: ${connectionsRef.current.length})`);
            } catch (err) {
                setStatus(`error: ${err?.message || err}`);
            } finally {
                runningRef.current = false;
            }
        };
        run();
        window.addEventListener('online', run);
        return () => window.removeEventListener('online', run);
    }, [user, isReady]);

    return (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 99999, background: '#000', color: '#0f0', fontSize: 11, padding: '4px 8px', fontFamily: 'monospace' }}>
            SYNC v2 | user: {user ? user.id.slice(0, 4) : 'none'} | ready: {String(isReady)} | {status}
        </div>
    );
}