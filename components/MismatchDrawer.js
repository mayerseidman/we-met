import { useState, useRef, useEffect } from "react";
import CloseButton from "../components/CloseButton";
import Avatar from "./Avatar";
import styles from "../styles/components/MismatchDrawer.module.scss";
import { EVENTS, formatEvent } from "../constants/events";

const cleanEvent = (name = '') => name.replace(/\s\d{4}$/, '').trim();

export default function MismatchDrawer({
    scannerName,
    scannerPhoto,
    scannedEvent,
    selectedEvent,
    onSelect,
    onClose,
    isModal = false,
}) {
    const [closing, setClosing] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const [search, setSearch] = useState("");
    const searchRef = useRef(null);

    const theirEvent = cleanEvent(scannedEvent);
    const myEvent = cleanEvent(selectedEvent);

    useEffect(() => {
        if (showAll) setTimeout(() => searchRef.current?.focus(), 50);
    }, [showAll]);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [onClose])

    const filteredEvents = EVENTS.filter(event =>
        event.name.toLowerCase().includes(search.toLowerCase())
    );

    const handleClose = () => {
        setClosing(true);
        setTimeout(onClose, 280);
    };

    const handleSelect = (label) => {
        setClosing(true);
        setTimeout(() => {
            onSelect(label);
            onClose();
        }, 280);
    };

    const body = (
        <>
            <div className={styles.summary}>
                <Avatar src={scannerPhoto} name={scannerName} size={40} />
                <p className={styles.summaryText}>
                    <strong>{scannerName}</strong> picked a different event than you.
                </p>
            </div>

            {!showAll ? (
                <>
                    <div className={styles.choiceLabel}>Which event to save them under?</div>
                    <div className={styles.choices}>
                        <button className={styles.choiceTile} onClick={() => handleSelect(theirEvent)}>
                        <span className={styles.choiceName} title={theirEvent}>{theirEvent}</span>
                            <span className={styles.choiceHint}>(theirs)</span>
                        </button>
                        <button className={styles.choiceTile} onClick={() => handleSelect(myEvent)}>
                        <span className={styles.choiceName} title={myEvent}>{myEvent}</span>
                        <span className={styles.choiceHint}>(yours)</span>
                        </button>
                    </div>
                    <button className={styles.otherLink} onClick={() => setShowAll(true)}>
                        Find Different Event
                    </button>
                </>
            ) : (
                <div className={styles.allEvents}>
                    <div className={styles.searchWrapper}>
                        <svg className={styles.searchIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input
                            ref={searchRef}
                            className={styles.searchInput}
                            type="text"
                            placeholder="Search events..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        {search && (
                            <button className={styles.searchClear} onClick={() => setSearch("")}>✕</button>
                        )}
                    </div>
                    <div className={isModal ? styles.eventList : styles.drawerEventList}>
                        {filteredEvents.length === 0 ? (
                            <div className={styles.noResults}>No Events Found</div>
                        ) : (
                            filteredEvents.map((event) => {
                                const label = formatEvent(event);
                                return (
                                    <button
                                        key={event.name}
                                        className={isModal ? styles.eventItem : styles.drawerEventItem}
                                        onClick={() => handleSelect(label)}
                                    >
                                        <span className={styles.eventName}>{label}</span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                    <button className={styles.backLink} onClick={() => setShowAll(false)}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                        Back
                    </button>
                </div>
            )}
        </>
    );

    if (isModal) {
        return (
            <div className={styles.modalOverlay} onClick={handleClose}>
                <div className={styles.modal} onClick={e => e.stopPropagation()}>
                    <CloseButton onClick={handleClose} className={styles.closeButtonPosition} />
                    <h3 className={styles.modalTitle}>Events Mismatch</h3>
                    {body}
                </div>
            </div>
        );
    }

    return (
        <>
            <div className={`${styles.backdrop} ${closing ? styles.backdropClosing : ''}`} onClick={handleClose} />
            <div className={`${styles.drawer} ${closing ? styles.drawerClosing : ''}`}>
                <div className={styles.header}>
                    <h3 className={styles.title}>Events Mismatch</h3>
                    <CloseButton onClick={handleClose} className={styles.closeButtonPosition} />
                </div>
                <div className={styles.drawerBody}>{body}</div>
            </div>
        </>
    );
}