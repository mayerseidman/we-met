import { useEffect, useRef } from 'react';
import { storageManager } from '../lib/storage/StorageManager';
import { syncPendingMeets, getMeets } from '../lib/db';

// Keeps this device and Supabase in step for signed-in users:
//  1. uploads meets that only exist on this device (e.g. scanned offline)
//  2. downloads meets that only exist in the cloud (e.g. new device)
// Runs on app open and whenever the device comes back online.

const meetKey = (m) =>
    m.connectedUserId || m.connected_user_id || `${m.name}|${m.phone || ''}`;

async function restoreMissingMeets(userId, localMeets) {
    const remote = await getMeets(userId);
    const localKeys = new Set(localMeets.map(meetKey));
    let added = 0;
    for (const row of remote) {
        if (!row.name || localKeys.has(meetKey(row))) continue;
        await storageManager.addConnection({
            name: row.name,
            phone: row.phone || null,
            instagram: row.instagram || null,
            about: row.about || null,
            photo: row.photo_url || null,
            connectedUserId: row.connected_user_id || null,
            event: row.event || null,
            scannedAt: row.scanned_at || row.created_at,
        });
        localKeys.add(meetKey(row));
        added++;
    }
    return added;
}

export default function MeetSync({ user }) {
    const runningRef = useRef(false);

    useEffect(() => {
        if (!user) return;

        const doSync = async () => {
            runningRef.current = true;
            try {
                const local = await storageManager.getConnections();
                await syncPendingMeets(user.id, local);
                const added = await restoreMissingMeets(user.id, local);
                if (added > 0) {
                    window.dispatchEvent(new Event('wemet:connections-updated'));
                }
            } catch (err) {
                console.error('Meet sync failed:', err);
            } finally {
                runningRef.current = false;
            }
        };

        const run = async () => {
            if (runningRef.current || !navigator.onLine) return;
            // Lock across tabs/app windows so two copies never sync at once
            if (navigator.locks) {
                await navigator.locks.request('we-met-meet-sync', { ifAvailable: true }, async (lock) => {
                    if (lock) await doSync();
                });
            } else {
                await doSync();
            }
        };

        run();
        window.addEventListener('online', run);
        return () => window.removeEventListener('online', run);
    }, [user]);

    return null;
}