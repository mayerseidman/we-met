import { useState, useEffect, useRef, useMemo } from "react";
import CloseButton from "../components/CloseButton";
import styles from "../styles/components/MeetsFilterPanel.module.scss";
import dd from "../styles/components/EventDropdown.module.scss";

export const TIME_PRESETS = [
    { key: "all", label: "All Time" },
    { key: "thisMonth", label: "This Month" },
    { key: "lastMonth", label: "Last Month" },
    { key: "thisYear", label: "This Year" },
];

// Show a search box in a dropdown once it has more options than this
const SEARCH_THRESHOLD = 8;

const CircleCheck = () => (
    <svg className={dd.checkmark} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
        <path d="M4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12ZM12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2ZM17.4571 9.45711L16.0429 8.04289L11 13.0858L8.20711 10.2929L6.79289 11.7071L11 15.9142L17.4571 9.45711Z"/>
    </svg>
);

function isInTimePeriod(scannedAt, timePeriod) {
    if (timePeriod === "all" || !scannedAt) return true;
    const date = new Date(scannedAt);
    const now = new Date();
    if (timePeriod === "thisMonth") {
        return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }
    if (timePeriod === "lastMonth") {
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return date.getFullYear() === lastMonth.getFullYear() && date.getMonth() === lastMonth.getMonth();
    }
    if (timePeriod === "thisYear") {
        return date.getFullYear() === now.getFullYear();
    }
    return true;
}

// ── Reusable filter dropdown — matches EventDropdown visual style ──
function FilterSelect({ label, value, options, onChange, searchable = false, searchPlaceholder = "Search...", emptyText = "No Results Found" }) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const wrapperRef = useRef(null);
    const searchRef = useRef(null);

    useEffect(() => {
        const handleOutside = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, []);

    // Reset search when closed, focus it when opened
    useEffect(() => {
        if (!open) {
            setQuery("");
            return;
        }
        if (searchable) {
            const t = setTimeout(() => searchRef.current?.focus(), 50);
            return () => clearTimeout(t);
        }
    }, [open, searchable]);

    const selected = options.find((o) => o.value === value);
    const q = query.trim().toLowerCase();
    const visibleOptions = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

    return (
        <div className={styles.field}>
            <label className={styles.fieldLabel}>{label}</label>
            <div className={dd.dropdown} ref={wrapperRef}>
                <button
                    type="button"
                    className={dd.trigger}
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={open}
                >
                    <span>{selected?.label}</span>
                    <svg
                        className={`${dd.arrow} ${open ? dd.arrowUp : ""}`}
                        width="14" height="14" viewBox="0 0 16 14" fill="currentColor"
                        xmlns="http://www.w3.org/2000/svg"
                    >
                        <path d="M2 2 L14 2 L8 12 Z" />
                    </svg>
                </button>

                {open && (
                    <div className={dd.menu}>
                        {searchable && (
                            <div className={dd.searchWrapper}>
                                <svg className={dd.searchIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                                </svg>
                                <input
                                    ref={searchRef}
                                    className={dd.searchInput}
                                    type="text"
                                    placeholder={searchPlaceholder}
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                                {query && (
                                    <button type="button" className={dd.searchClear} onClick={() => setQuery("")}>✕</button>
                                )}
                            </div>
                        )}

                        <div className={dd.menuList}>
                            {visibleOptions.length === 0 ? (
                                <div className={dd.noResults}>{emptyText}</div>
                            ) : (
                                visibleOptions.map((opt) => {
                                    const isSelected = opt.value === value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            className={`${dd.option} ${isSelected ? dd.optionSelected : ""}`}
                                            onClick={() => { onChange(opt.value); setOpen(false); }}
                                        >
                                            {opt.label}
                                            {isSelected && <CircleCheck />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function MeetsFilterPanel({
    isMobile,
    initialFestival = "all",
    initialTimePeriod = "all",
    connections = [],
    onApply,
    onClose,
}) {
    const [festival, setFestival] = useState(initialFestival);
    const [timePeriod, setTimePeriod] = useState(initialTimePeriod);
    const [closing, setClosing] = useState(false);

    const liveCount = useMemo(() => {
        return connections.filter((c) => {
            if (festival !== "all" && c.event !== festival) return false;
            if (timePeriod !== "all" && !isInTimePeriod(c.scannedAt, timePeriod)) return false;
            return true;
        }).length;
    }, [connections, festival, timePeriod]);

    // Only festivals you actually have meets at
    const myFestivals = useMemo(() => {
        const names = connections
            .map((c) => c.event)
            .filter((e) => e && e !== "Unknown");
        return [...new Set(names)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    }, [connections]);

    // Lock page scroll without the scrollbar jump
    useEffect(() => {
        const html = document.documentElement;
        const body = document.body;
        const scrollbarWidth = window.innerWidth - html.clientWidth;
        const prev = {
            htmlOverflow: html.style.overflow,
            bodyOverflow: body.style.overflow,
            bodyPadding: body.style.paddingRight,
        };
        html.style.overflow = "hidden";
        body.style.overflow = "hidden";
        if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
        return () => {
            html.style.overflow = prev.htmlOverflow;
            body.style.overflow = prev.bodyOverflow;
            body.style.paddingRight = prev.bodyPadding;
        };
    }, []);

    const handleClose = () => {
        setClosing(true);
        setTimeout(onClose, 220);
    };

    // Esc closes the panel (the X is hidden on desktop)
    useEffect(() => {
        const onKey = (e) => { if (e.key === "Escape") handleClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleClear = () => {
        setFestival("all");
        setTimePeriod("all");
    };

    const handleView = () => {
        setClosing(true);
        setTimeout(() => {
            onApply({ festival, timePeriod });
            onClose();
        }, 220);
    };

    const festivalOptions = [
        { value: "all", label: "All Festivals" },
        ...myFestivals.map((name) => ({ value: name, label: name })),
    ];

    const timeOptions = TIME_PRESETS.map((preset) => ({ value: preset.key, label: preset.label }));

    return (
        <>
            <div
                className={`${styles.backdrop} ${closing ? styles.backdropClosing : ""}`}
                onClick={handleClose}
            />
            <div
                className={`${styles.panel} ${isMobile ? styles.panelMobile : styles.panelDesktop} ${closing ? styles.panelClosing : ""}`}
            >
                <div className={styles.header}>
                    <h3 className={styles.title}>Filters</h3>
                    <CloseButton onClick={handleClose} className={styles.closeButtonPosition} />
                </div>

                <div className={styles.body}>
                    <FilterSelect
                        label="Festival"
                        value={festival}
                        options={festivalOptions}
                        onChange={setFestival}
                        searchable={festivalOptions.length > SEARCH_THRESHOLD}
                        searchPlaceholder="Search festivals..."
                        emptyText="No Festivals Found"
                    />
                    <FilterSelect
                        label="Time Period"
                        value={timePeriod}
                        options={timeOptions}
                        onChange={setTimePeriod}
                    />
                </div>

                <div className={styles.footer}>
                    <button
                        className={styles.clearBtn}
                        onClick={handleClear}
                        disabled={festival === "all" && timePeriod === "all"}
                    >
                        Clear
                    </button>
                    <button
                        className={styles.viewBtn}
                        onClick={handleView}
                        disabled={liveCount === 0}
                    >
                        View{' '}
                        <span key={liveCount} className={styles.viewBtnCount}>({liveCount})</span>
                    </button>
                </div>
            </div>
        </>
    );
}