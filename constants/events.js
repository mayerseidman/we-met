// ══════════════════════════════════════════════════════════════
// constants/events.js
// ══════════════════════════════════════════════════════════════
// Master list of supported festivals and events.
//
// Names are evergreen — no year suffix. The year a connection
// happened is captured by the Meet's own timestamp.
//
// To add an event: add its name anywhere in FESTIVALS below —
// the list is sorted A–Z automatically. "General" always stays last.
// To retire one: just remove it — existing Meets store the name
// as plain text, so removing it here doesn't affect old data.
// ══════════════════════════════════════════════════════════════

const FESTIVALS = [
    // ── Burns & regionals ───────────────────────────────────
    "Afrikaburn", "Alchemy", "Apogaea", "Blazing Swan", "Borderland",
    "Burning Man", "Burning Seed", "Element 11", "Firefly", "Flipside",
    "Fuego Austral", "Kiez Burn", "Love Burn", "Midburn", "Nowhere",
    "Playa del Fuego", "Saguaro Man", "Transformus",

    // ── Transformational & psytrance ───────────────────────
    "Boom", "Desert Hearts", "Envision", "Epizode", "Fusion", "Garbicz",
    "Lightning in a Bottle", "Lucidity", "Modem", "Ocaso", "Ozora",
    "Psy-Fi", "Rainbow Serpent", "Shambhala", "Symbiosis",
    "Universo Paralello", "Waking Life", "Wanderlust", "Wonderfruit",

    // ── USA & Canada ───────────────────────────────────────
    "Austin City Limits", "Bass Canyon", "Bass Coast", "Beyond Wonderland",
    "Bonnaroo", "BottleRock", "Bumbershoot", "Coachella", "CRSSD",
    "Dirtybird Campout", "EDC", "Electric Forest", "Elements",
    "Gem & Jam", "Governors Ball", "Hangout", "Hulaween", "Life is Beautiful",
    "Lollapalooza", "Lost Lands", "Movement", "Newport Folk",
    "Northern Nights", "Ohana", "Osheaga", "Outside Lands", "Pickathon",
    "Pitchfork Music Festival", "Portola", "Rolling Loud", "Shaky Knees",
    "Sonic Bloom", "Summer Camp", "Summerfest", "Telluride Bluegrass",
    "Ultra", "When We Were Young",

    // ── UK & Ireland ───────────────────────────────────────
    "All Points East", "Bluedot", "Boardmasters", "Body & Soul",
    "Boomtown", "Creamfields", "Download", "Electric Picnic",
    "End of the Road", "Field Day", "Glastonbury", "Green Man",
    "Houghton", "Isle of Wight", "Kendal Calling", "Latitude",
    "Lost Village", "Meadows in the Mountains", "Parklife",
    "Reading & Leeds", "Secret Garden Party", "Shambala", "We Out Here",
    "Wilderness", "Wireless",

    // ── Europe ─────────────────────────────────────────────
    "Amsterdam Dance Event", "Awakenings", "BBK Live", "Benicàssim",
    "Best Kept Secret", "Colours of Ostrava", "Cruïlla", "Defected Croatia",
    "DGTL", "Distortion", "Dour", "Down the Rabbit Hole", "Electric Castle",
    "Exit", "Flow", "Hideout", "Hurricane", "Kappa FuturFestival",
    "Lowlands", "Mad Cool", "Montreux Jazz", "Mysteryland", "Nature One",
    "Neversea", "NOS Alive", "Open'er", "Øya", "Paléo", "Parookaville",
    "Pohoda", "Primavera Sound", "Pukkelpop", "Rock am Ring",
    "Rock Werchter", "Roskilde", "Sónar", "Southside", "Sziget",
    "Terraforma", "Tomorrowland", "Untold", "Way Out West",

    // ── Rest of world ──────────────────────────────────────
    "Afro Nation", "Afropunk", "Bahidorá", "Ceremonia", "Day Zero",
    "Falls Festival", "Fuji Rock", "Kala", "Rhythm & Vines", "Rock in Rio",
    "Splendour in the Grass", "Zamna",
];

export const EVENTS = [
    ...[...new Set(FESTIVALS)]
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
        .map((name) => ({ name })),
    { name: "General" },
];

export const formatEvent = (event) => event.name;