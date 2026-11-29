// App-wide toast. Survives page navigation because it lives in _app.js.
// Usage: toast('Saved!')   or   toastFrom('welcome', { delay: 500 })

export function toast(message, { delay = 0 } = {}) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('wemet:toast', { detail: { message, delay } }));
}

// A few ways to say each thing — one is picked at random each time.
const MESSAGES = {
    welcome: [
        '👋 Welcome Back!',
        '✨ Good To See You Again!',
        "🎪 You're Back!",
        '🙌 Hey Hey, Welcome Back!',
        '🪩 Back In The Mix!',
    ],
    goodbye: [
        '👋 See You Next Time!',
        '✌️ Catch You Later!',
        '🌙 Until Next Time!',
        '💫 Go Make Some Memories!',
        '🎶 See You On The Dance Floor!',
    ],
    profileCreated: [
        '🎉 Profile Created!',
        "🙌 You're All Set!",
        '🎪 Welcome To We Met!',
    ],
    profileUpdated: [
        '✨ Profile Updated!',
        '💅 Looking Good!',
        '🌟 All Saved!',
    ],
    passwordUpdated: [
        '🔐 Password Updated!',
        '🔑 New Password, All Set!',
    ],
};

export function toastFrom(key, options) {
    const list = MESSAGES[key];
    if (!list) return;
    toast(list[Math.floor(Math.random() * list.length)], options);
}