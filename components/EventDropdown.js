import { useState, useRef, useEffect } from "react";
import styles from "../styles/components/EventDropdown.module.scss";
import { EVENTS, formatEvent } from "../constants/events";

// ══════════════════════════════════════════════════════════════
// EventDropdown Component
// ══════════════════════════════════════════════════════════════
// Custom dropdown with search filtering and neobrutalist styling

export default function EventDropdown({ selectedEvent, onEventChange, onOpenDrawer, onDropdownToggle, dark = false }) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const dropdownRef = useRef(null);
    const searchRef = useRef(null);
    const menuRef = useRef(null);

    const filteredEvents = EVENTS.filter(event =>
        event.name.toLowerCase().includes(search.toLowerCase())
    );

    const toggleDropdown = () => {
        if (onOpenDrawer) {
            onOpenDrawer();
            return;
        }
        const newState = !isOpen;
        setIsOpen(newState);
        onDropdownToggle?.(newState);
        if (!newState) setSearch("");
    };

    useEffect(() => {
        if (isOpen && searchRef.current) {
            setTimeout(() => {
                searchRef.current?.focus({ preventScroll: true });
                menuRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }, 50);
        }
    }, [isOpen]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
                setSearch("");
                onDropdownToggle?.(false);
            }
        };
        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen, onDropdownToggle]);

    const handleSelect = (event) => {
        const label = formatEvent(event);
        onEventChange(label);
        setIsOpen(false);
        setSearch("");
        onDropdownToggle?.(false);
    };

    return (
        <div className={styles.dropdown} ref={dropdownRef}>
            <button
                className={`${styles.trigger} ${dark ? styles.triggerDark : ""}`}
                onClick={toggleDropdown}
                aria-expanded={isOpen}
            >
                <span>{selectedEvent}</span>
                <svg
                    className={`${styles.arrow} ${isOpen ? styles.arrowUp : ""}`}
                    width="16"
                    height="14"
                    viewBox="0 0 16 14"
                    fill="currentColor"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path d="M2 2 L14 2 L8 12 Z" />
                </svg>
            </button>
            {isOpen && (
                <div className={styles.menu} ref={menuRef}>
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
                            onClick={(e) => e.stopPropagation()}
                        />
                        {search && (
                            <button className={styles.searchClear} onClick={() => setSearch("")}>✕</button>
                        )}
                    </div>
                    <div className={styles.menuList}>
                        {filteredEvents.length === 0 ? (
                            <div className={styles.noResults}>No Events Found</div>
                        ) : (
                            filteredEvents.map((event) => {
                                const label = formatEvent(event);
                                const isSelected = label === selectedEvent;
                                return (
                                    <button
                                        key={event.name}
                                        className={`${styles.option} ${isSelected ? styles.optionSelected : ""}`}
                                        onClick={() => handleSelect(event)}
                                    >
                                        {label}
                                        {isSelected && (
                                            <svg className={styles.checkmark} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                                                <path d="M4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12ZM12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2ZM17.4571 9.45711L16.0429 8.04289L11 13.0858L8.20711 10.2929L6.79289 11.7071L11 15.9142L17.4571 9.45711Z"/>
                                            </svg>
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}