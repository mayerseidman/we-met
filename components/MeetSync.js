import { useEffect, useRef } from 'react';
import { useStorage } from '../hooks/useStorage';
import { syncPendingMeets } from '../lib/db';

// Invisible helper: pushes offline-scanned meets to Supabase
// when the app opens and whenever the device comes back online.
export default function MeetSync({ user }) {
    const { connections, isReady } = useStorage();
    const connectionsRef = useRef(connections);
    const runningRef = useRef(false);

    useEffect(() => { connectionsRef.current = connections }, [connections]);

    useEffect(() => {
        if (!user || !isReady) return;
        const run = async () => {
            console.log('MeetSync run', { user: user?.id, online: navigator.onLine, meets: connectionsRef.current.length });
            if (runningRef.current || !navigator.onLine) return;
            runningRef.current = true;
            try {
                await syncPendingMeets(user.id, connectionsRef.current);
            } catch (err) {
                console.error('Meet sync failed:', err);
            } finally {
                runningRef.current = false;
            }
        };
        run();
        window.addEventListener('online', run);
        return () => window.removeEventListener('online', run);
    }, [user, isReady]);

    return null;
}