import { useRouter } from 'next/router';
import styles from '../styles/components/ConnectTitle.module.scss';

const LABEL = { show: 'Show QR', scan: 'Scan QR' };
const OTHER = { show: 'scan', scan: 'show' };

const ScanIcon = () => (
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 3H21V8H19V5H15V3ZM9 3V5H5V8H3V3H9ZM15 21V19H19V16H21V21H15ZM9 21H3V16H5V19H9V21ZM3 11H21V13H3V11Z" /></svg>
);
const QrIcon = () => (
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 17V16H13V13H16V15H18V17H17V19H15V21H13V18H15V17H16ZM21 21H17V19H19V17H21V21ZM3 3H11V11H3V3ZM5 5V9H9V5H5ZM13 3H21V11H13V3ZM15 5V9H19V5H15ZM3 13H11V21H3V13ZM5 15V19H9V15H5ZM18 13H21V15H18V13ZM6 6H8V8H6V6ZM6 16H8V18H6V16ZM16 6H18V8H16V6Z" /></svg>
);

// variant "words" = D (both titles, other faded) · "icon" = A (faded icon next to title)
export default function ConnectTitle({ active, variant = 'words', titleClassName = '', dark = false }) {
    const router = useRouter();
    const other = OTHER[active];
    // replace (not push) so Back doesn't bounce between Show and Scan
    const go = () => router.replace(`/connect?tab=${other}`, undefined, { shallow: true });

    return (
        <div className={`${styles.wrap} ${dark ? styles.dark : ''}`}>
            {variant === 'words' ? (
                // fixed order: Show left, Scan right, so nothing jumps when you switch
                ['show', 'scan'].map(id => id === active ? (
                    <h1 key={id} className={`${titleClassName} ${styles.active}`}>{LABEL[id]}</h1>
                ) : (
                    <h1 key={id} className={`${titleClassName} ${styles.faded}`}>
                        <button type="button" className={styles.fadedBtn} onClick={go}>{LABEL[id]}</button>
                    </h1>
                ))
            ) : (
                <>
                    <h1 className={titleClassName}>{LABEL[active]}</h1>
                    <button type="button" className={styles.iconBtn} onClick={go} aria-label={`Switch to ${LABEL[other]}`}>
                        {other === 'scan' ? <ScanIcon /> : <QrIcon />}
                    </button>
                </>
            )}
        </div>
    );
}