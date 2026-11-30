// ══════════════════════════════════════════════════════════════
// pages/_app.js
// ══════════════════════════════════════════════════════════════
// App entry point — wraps every page with shared layout and logic.
//
// WHY THIS EXISTS:
// Next.js renders every page through _app.js first.
// We use it to:
// 1. Check auth state and route accordingly
// 2. Show the bottom nav on all pages that need it
// 3. Show the ConnectPopover globally
//
// ROUTING LOGIC:
// - Has local profile → /meets (offline-first, no account needed)
// - Has session, no local profile → /profile (has account, needs to set up profile)
// - No profile, no session → /landing (brand new user)

import { useEffect, useState } from "react";
import { useRouter } from 'next/router';
import BottomNav from '../components/BottomNav';
import ConnectPopover from '../components/ConnectPopover';
import { useAuth } from '../hooks/useAuth';
import { useStorage } from '../hooks/useStorage';
import Head from 'next/head'
import MeetSync from '../components/MeetSync';
import Toast from '../components/Toast';
import { useToast } from '../hooks/useToast';

import "../styles/globals.css";

function MyApp({ Component, pageProps }) {
    const router = useRouter();
    const { user, loading: authLoading, profileSynced } = useAuth();
    const { profile, isReady } = useStorage();
    const [mounted, setMounted] = useState(false);
    const [showConnectDrawer, setShowConnectDrawer] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    const { toastMessage, toastVisible, showToast, hideToast } = useToast();

    useEffect(() => {
        const onToast = (e) => {
            const { message, delay } = e.detail || {};
            if (!message) return;
            setTimeout(() => showToast(message), delay || 0);
        };
        window.addEventListener('wemet:toast', onToast);
        return () => window.removeEventListener('wemet:toast', onToast);
    }, []);

    const isPendingProfileSync = router.pathname === '/' && (authLoading || (user && !profileSynced))
    const isHomeRedirecting = router.pathname === '/' && !authLoading && isReady && profileSynced && (profile || user)


    // Must be first effect — gates everything else
    useEffect(() => {
        setMounted(true);
    }, []);

    // ── Routing gatekeeper ────────────────────────────────────
    useEffect(() => {
        if (authLoading || !isReady || !router.isReady) return;
        // If user is signed in, wait for profile sync before routing
        if (user && !profileSynced) return;

        const publicPages = ['/landing', '/auth'];
        if (publicPages.includes(router.pathname)) return;

        if (router.pathname === '/') {
            if (profile) {
                router.push('/meets');
            } else if (user) {
                router.push('/profile');
            }
            // No profile, no session → stay at '/' to render the marketing page.
        }
    }, [user, authLoading, isReady, profile, router, profileSynced]);

    // ── Service worker ────────────────────────────────────────
    useEffect(() => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').then(() => {
                console.log('Service worker registered')
            }).catch((err) => {
                console.error('Service worker registration failed:', err)
            })
        }
    }, []);

    // ── Capture the install prompt app-wide ───────────────────
    useEffect(() => {
        const onPrompt = (e) => {
            e.preventDefault()
            window.__installPrompt = e
            window.dispatchEvent(new Event('installpromptready'))
        }
        const onInstalled = () => { window.__installPrompt = null }

        window.addEventListener('beforeinstallprompt', onPrompt)
        window.addEventListener('appinstalled', onInstalled)
        return () => {
            window.removeEventListener('beforeinstallprompt', onPrompt)
            window.removeEventListener('appinstalled', onInstalled)
        }
    }, []);

    useEffect(() => {
        if (!showConnectDrawer) return;
        const html = document.documentElement;
        const body = document.body;
        const scrollbarWidth = window.innerWidth - html.clientWidth; // 0 if no scrollbar
        const prev = {
            htmlOverflow: html.style.overflow,
            bodyOverflow: body.style.overflow,
            bodyPadding: body.style.paddingRight,
        };
        html.style.overflow = 'hidden';
        body.style.overflow = 'hidden';
        if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
        return () => {
            html.style.overflow = prev.htmlOverflow;
            body.style.overflow = prev.bodyOverflow;
            body.style.paddingRight = prev.bodyPadding;
        };
    }, [showConnectDrawer]);

    // Reset dropdown state on navigation
    useEffect(() => {
        setIsDropdownOpen(false);
    }, [router.pathname, router.query.tab]);

    // ── Connect popover handlers ──────────────────────────────
    const handleConnectClick = () => setShowConnectDrawer((open) => !open);
    useEffect(() => {
        if (!showConnectDrawer) return;
        const html = document.documentElement;
        const body = document.body;
        const prevHtml = html.style.overflow;
        const prevBody = body.style.overflow;
        html.style.overflow = 'hidden';
        body.style.overflow = 'hidden';
        return () => {
            html.style.overflow = prevHtml;
            body.style.overflow = prevBody;
        };
    }, [showConnectDrawer]);

    const handleDrawerSelect = (action) => {
        setShowConnectDrawer(false);
        const currentTab = router.query.tab;
        if (currentTab !== action) {
            router.push(`/connect?tab=${action}`);
        }
    };

    const handleDrawerClose = () => setShowConnectDrawer(false);

    // Don't show nav on landing, auth, or home redirect pages
    const hideNav = ['/', '/landing', '/auth', '/reset-password'].includes(router.pathname);
    const showNav = !hideNav;

    // Open Graph meta tags for the marketing page — rendered above the
    // mount gate so SSR HTML includes them (crawlers don't run JS).
    const isMarketing = router.pathname === '/';
    const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://we-met-preview.vercel.app');
    const ogHead = isMarketing && (
        <Head>
            <meta property="og:type" content="website" />
            <meta property="og:url" content={siteUrl} />
            <meta property="og:title" content="We Met — never lose a festival connection" />
            <meta property="og:description" content="Save everyone you meet at festivals and keep the magic alive." />
            <meta property="og:image" content={`${siteUrl}/api/og`} />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:alt" content="We Met — festival connection app" />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content="We Met — never lose a festival connection" />
            <meta name="twitter:description" content="Save everyone you meet at festivals and keep the magic alive." />
            <meta name="twitter:image" content={`${siteUrl}/api/og`} />
            <meta name="twitter:image:alt" content="We Met — festival connection app" />
        </Head>
    );

    // Block render until client has mounted, storage is ready, and (for a
    // logged-in user landing on '/') we know whether to redirect them —
    // otherwise the marketing page briefly flashes before the redirect fires.

    if (!mounted || !isReady || isPendingProfileSync || isHomeRedirecting) {
        return (
            <>
                {ogHead}
                <div style={{ minHeight: '100vh', background: '#FFEFD7' }} />
            </>
        );
    }

    return (
        <div suppressHydrationWarning>
            {ogHead}
            <Head>
                <link rel="manifest" href="/manifest.json" />
                <meta name="theme-color" content="#F5722F" />
                <meta name="mobile-web-app-capable" content="yes" />
                <meta name="apple-mobile-web-app-status-bar-style" content="default" />
                <meta name="apple-mobile-web-app-title" content="We Met" />
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@500..700&display=swap" rel="stylesheet" />
            </Head>
            <div key={router.pathname + (router.query.tab || '')} className="pageTransition">
                <Component
                    {...pageProps}
                    onDropdownToggle={setIsDropdownOpen}
                    user={user}
                    authLoading={authLoading}
                />
            </div>
            {showNav && (
                <BottomNav
                    onConnectClick={handleConnectClick}
                    isHidden={isDropdownOpen}
                />
            )}
            <MeetSync user={user} />
            <Toast message={toastMessage} visible={toastVisible} onHide={hideToast} />
            {showConnectDrawer && (
                <ConnectPopover
                    onSelectAction={handleDrawerSelect}
                    onClose={handleDrawerClose}
                />
            )}
        </div>
    );
}

export default MyApp;