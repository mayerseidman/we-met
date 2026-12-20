// ══════════════════════════════════════════════════════════════
// components/ReviewBanner.js
// "4 Meets to Review" banner on Meets (chaos import).
// Not dismissable — it goes away when the review queue is empty.
// Reads its own count from IndexedDB and updates on 'wemet:reviews-updated'.
// ══════════════════════════════════════════════════════════════

import { useEffect, useState } from "react";
import Link from "next/link";
import { storageManager } from "../lib/storage/StorageManager";
import styles from "../styles/components/ReviewBanner.module.scss";

export default function ReviewBanner() {
    const [count, setCount] = useState(0);

    useEffect(() => {
        let alive = true;
        const load = async () => {
            const n = await storageManager.countPendingReviews();
            if (alive) setCount(n);
        };
        load();
        window.addEventListener("wemet:reviews-updated", load);

        // DEV ONLY: lets you add/clear fake reviews from the console while testing
        if (process.env.NODE_ENV === "development") window.storageManager = storageManager;

        return () => {
            alive = false;
            window.removeEventListener("wemet:reviews-updated", load);
        };
    }, []);

    if (count === 0) return null;
    return (
        <Link href="/review" className={styles.banner}>
            <span className={styles.badge}>{count}</span>
            <span className={styles.info}>
                <span className={styles.title}>{count === 1 ? "Meet" : "Meets"} to Review</span>
                <span className={styles.sub}>From your screenshots</span>
            </span>
            <svg className={styles.chevron} width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z" />
            </svg>
        </Link>
    );
}
