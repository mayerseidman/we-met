// Validation functions
export const isValidPhone = (phone = '') => {
    const trimmed = phone.trim();
    if (!/^\+?[\d\s\-().]+$/.test(trimmed)) return false;
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
};

// Profile needs at least one way to reach you
export const CONTACT_MISSING_MESSAGE = 'Add a phone or Instagram :)';

export const hasContact = (profile = {}) => {
    const phone = (profile.phone || '').trim();
    const instagram = (profile.instagram || '').replace(/^@+/, '').trim();
    if (phone && !isValidPhone(phone)) return false;
    return !!(phone || instagram);
};

// One way to tell meets apart: account ID if they have one, otherwise name + phone + Instagram
export const meetKey = (m = {}) => {
    const id = m.connectedUserId || m.connected_user_id || m.userId;
    if (id) return `id:${id}`;
    const name = (m.name || '').trim().toLowerCase();
    const phone = (m.phone || '').replace(/\D/g, '');
    const ig = (m.instagram || '').replace(/^@+/, '').trim().toLowerCase();
    return `${name}|${phone}|${ig}`;
};

// Form field definitions
export const FORM_FIELDS = [
    {
        name: 'name',
        label: 'NAME',
        type: 'text',
        placeholder: 'What can we call you?',
        required: true,
        errorMessage: 'Name required :)',
    },
    {
        name: 'phone',
        label: 'PHONE',
        type: 'tel',
        placeholder: 'What are your digits?',
        required: false,
        invalidMessage: "Hmm, that number doesn't look right :)",
    },
    {
        name: 'instagram',
        label: 'INSTAGRAM',
        type: 'text',
        placeholder: "What's your handle?",
        required: false,
    },
    {
        name: 'location',
        label: 'LOCATION',
        type: 'text',
        placeholder: 'Where do you live?',
        required: false,
    },
    {
        name: 'about',
        label: 'ABOUT',
        type: 'textarea',
        placeholder: "Something people will remember you by (60 max) :)",
        required: false,
    },
];

export const SAMPLE_DATA = {
    name: "Big Maestro",
    phone: "+1 114-432-3087",
    instagram: "bigmaestrotimo99",
    location: "Columbus, Ohio",
    about: "Add something people will remember you by :)",
    photo: null,
};

export const PLACEHOLDER_HEADSHOT = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&h=300&fit=crop";

export const EMPTY_PROFILE = {
    name: "",
    phone: "",
    instagram: "",
    location: "",
    about: "",
    photo: null,
};

export const DEV_MODE_OPTIONS = [
    { key: 'newUser',   label: 'New User' },
    { key: 'hasInfo',   label: 'Has Info' },
    { key: 'hasPhoto',  label: 'Has Photo' },
    { key: 'isEditing', label: 'Editing' },
    { key: 'showErrors',label: 'Show Errors' },
    { key: 'isSaving',  label: 'Saving State' },
    { key: 'isSaved',   label: 'Saved State' },
];