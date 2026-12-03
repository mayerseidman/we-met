import styles from "../styles/components/ShowQR.module.scss";

export default function EmptyState({ onSetEditing }) {
    return (
        <div className={styles.emptyState}>
            <p className={styles.emptyText}>
                Add your profile to connect with people you meet!
            </p>
            <div className={styles.qrCard}>
                <div className={styles.brandPlaceholder}>
                    <img src="/icons/pop/waving-hand.svg" alt="" width={95} height={95} />
                </div>
            </div>
            <button className={styles.addProfileBtn} onClick={() => onSetEditing(true)}>
                ADD PROFILE
            </button>
        </div>
    );
}