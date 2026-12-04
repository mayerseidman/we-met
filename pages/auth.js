import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { signUp, signIn, resetPassword } from '../lib/auth'
import { toastFrom } from '../lib/toast'
import { restoreProfile } from '../lib/restoreProfile'
import styles from '../styles/pages/Auth.module.scss'

const POP = '/icons/pop'

// Turn Supabase's technical errors into friendly ones
const friendlyError = (message = '') => {
    const m = message.toLowerCase()
    if (m.includes('invalid login')) return "Email or password is nots correct, try again :)"
    if (m.includes('email not confirmed')) return 'Almost there! Confirm your email first, check your inbox :)'
    if (m.includes('already registered') || m.includes('already been registered')) return 'That email already has an account, try signing in :)'
    if (m.includes('password should be')) return 'Password needs at least 6 characters :)'
    if (m.includes('rate limit')) return 'Too many tries, give it a minute and try again'
    if (m.includes('fetch') || m.includes('network')) return "Can't connect right now, try again when you're online"
    if (m.includes('invalid format') || m.includes('validate email')) return "That email doesn't look right :)"
    return 'Something went wrong, try again :)'
}

// Shared "open your inbox" buttons for the Email Sent / Reset Link Sent screens
const EmailProviders = () => (
    <div className={styles.emailProviders}>
        <a href="https://mail.google.com" target="_blank" rel="noopener noreferrer" className={styles.providerBtn}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width={16} height={16}><path d="M20.283 10.356h-8.327v3.451h4.792c-.446 2.193-2.313 3.453-4.792 3.453a5.27 5.27 0 0 1-5.279-5.28 5.27 5.27 0 0 1 5.279-5.279c1.259 0 2.397.447 3.29 1.178l2.6-2.599c-1.584-1.381-3.615-2.233-5.89-2.233a8.908 8.908 0 0 0-8.934 8.934 8.908 8.908 0 0 0 8.934 8.934c4.467 0 8.529-3.249 8.529-8.934 0-.528-.081-1.097-.202-1.625z"/></svg>
            Gmail
        </a>
        <a href="https://outlook.live.com" target="_blank" rel="noopener noreferrer" className={styles.providerBtn}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width={16} height={16}><path d="M7.462 0H0v7.19h7.462zM0 9.143v7.19h7.462v-7.19zm9.143 0v7.19H16.6v-7.19zm7.457 0v7.19H24v-7.19zM9.143 0v7.19H16.6V0zm7.457 0v7.19H24V0zm0 16.286V24H24v-7.714zm-7.457 0V24H16.6v-7.714zM0 16.286V24h7.462v-7.714zm9.143 0V24H16.6v-7.714z"/></svg>
            Outlook
        </a>
        <a href="mailto:" className={styles.providerBtn}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width={16} height={16}><path d="M3 3h18a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm17 4.238l-7.928 7.1L4 7.216V19h16V7.238zM4.511 5l7.55 6.662L19.502 5H4.511z"/></svg>
            Mail App
        </a>
    </div>
)

export default function AuthPage() {
    const router = useRouter()
    const [resetSent, setResetSent] = useState(false)
    const [mode, setMode] = useState('signup')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [fieldErrors, setFieldErrors] = useState({})
    const [badLogin, setBadLogin] = useState(false)
    const [verificationSent, setVerificationSent] = useState(false)
    const [forgotPassword, setForgotPassword] = useState(false)
    const emailRef = useRef(null)

    useEffect(() => {
        if (!router.isReady) return
        if (router.query.mode === 'signin' || router.query.mode === 'signup') {
            setMode(router.query.mode)
        }
    }, [router.isReady, router.query.mode])

    // Put the cursor in the email field once the screen has settled
    useEffect(() => {
        const t = setTimeout(() => emailRef.current?.focus(), 150)
        return () => clearTimeout(t)
    }, [mode, forgotPassword, resetSent, verificationSent])

    const clearErrors = () => {
        setError(null)
        setFieldErrors({})
        setBadLogin(false)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        const missing = {}
        if (!email.trim()) missing.email = 'Email required :)'
        if (!password) missing.password = 'Password required :)'
        if (missing.email || missing.password) {
            clearErrors()
            setFieldErrors(missing)
            return
        }
        setLoading(true)
        clearErrors()

        const { data, error } = mode === 'signup'
            ? await signUp(email, password)
            : await signIn(email, password)

        if (error) {
            setError(friendlyError(error.message))
            if (error.message.toLowerCase().includes('invalid login')) setBadLogin(true)
            setLoading(false)
            return
        }

        if (mode === 'signup') {
            setVerificationSent(true)
            setLoading(false)
            return
        }

        if (data?.user?.id) {
            try { await restoreProfile(data.user.id) } catch (err) { console.error('Profile restore failed:', err) }
        }

        toastFrom('welcome', { delay: 500 })
        const redirectTo = router.query.redirect || '/'
        router.push(redirectTo)
    }

    const handleForgotPassword = async (e) => {
        e.preventDefault()
        if (!email.trim()) {
            setError(null)
            setFieldErrors({ email: 'Email required :)' })
            return
        }
        setLoading(true)
        clearErrors()

        const { error } = await resetPassword(email)

        if (error) {
            setError(friendlyError(error.message))
            setLoading(false)
            return
        }

        setLoading(false)
        setResetSent(true)
    }

    return (
        <div className={styles.page}>
            <div className={`${styles.content} ${styles.contentFit}`}>
                <div className={styles.brandRow}>
                    <div className={styles.iconTile}>
                        <img src={`${POP}/waving-hand.svg`} alt="" width={56} height={56} />
                    </div>
                    <h1 className={styles.brandName}>WE MET</h1>
                </div>

                {verificationSent ? (
                    <>
                        <div className={styles.statusRow}>
                            <img src={`${POP}/shield-check.svg`} alt="" width={20} height={20} />
                            <span className={styles.statusTitle}>Email Sent!</span>
                        </div>
                        <p className={styles.subtitle}>Use the link in the email to confirm your account.</p>
                        <EmailProviders />
                        <p className={styles.toggle}>
                            <button type="button" className={styles.toggleBtn} onClick={() => { setVerificationSent(false); setMode('signin'); }}>
                                Back to Sign In
                            </button>
                        </p>
                    </>
                ) : forgotPassword ? (
                    <>
                        {resetSent ? (
                            <>
                                <div className={styles.statusRow}>
                                    <img src={`${POP}/key.svg`} alt="" width={20} height={20} />
                                    <span className={styles.statusTitle}>Reset Link Sent!</span>
                                </div>
                                <p className={styles.subtitle}>Tap the link in the email to pick a new password.</p>
                                <EmailProviders />
                                <p className={styles.toggle}>
                                    <button type="button" className={styles.toggleBtn} onClick={() => { setForgotPassword(false); setResetSent(false); clearErrors(); }}>
                                        Back to Sign In
                                    </button>
                                </p>
                            </>
                        ) : (
                            <>
                                <p className={styles.subtitle}>
                                    Enter your email and we&apos;ll send you a reset link.
                                </p>
                                <form onSubmit={handleForgotPassword} className={styles.form} noValidate>
                                    <div className={styles.formGroup}>
                                        <label className={styles.label}>Email</label>
                                        <input
                                            ref={emailRef}
                                            type="email"
                                            value={email}
                                            onChange={(e) => { setEmail(e.target.value); setFieldErrors(f => ({ ...f, email: null })) }}
                                            className={`${styles.input} ${fieldErrors.email ? styles.inputError : ''}`}
                                            placeholder="your@email.com"
                                            required
                                        />
                                        {fieldErrors.email && <p className={styles.fieldError}>{fieldErrors.email}</p>}
                                    </div>
                                    {error && <p className={styles.error}>{error}</p>}
                                    <button type="submit" className={styles.submitBtn} disabled={loading}>
                                        {loading ? 'Sending...' : 'Send Reset Link'}
                                    </button>
                                </form>
                                <p className={styles.toggle}>
                                    <button type="button" className={styles.toggleBtn} onClick={() => { setForgotPassword(false); clearErrors(); }}>
                                        Back to Sign In
                                    </button>
                                </p>
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <form onSubmit={handleSubmit} className={styles.form} noValidate>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Email</label>
                                <input
                                    ref={emailRef}
                                    type="email"
                                    value={email}
                                    onChange={(e) => { setEmail(e.target.value); setFieldErrors(f => ({ ...f, email: null })); setBadLogin(false) }}
                                    className={`${styles.input} ${fieldErrors.email || badLogin ? styles.inputError : ''}`}
                                    placeholder="your@email.com"
                                    required
                                />
                                {fieldErrors.email && <p className={styles.fieldError}>{fieldErrors.email}</p>}
                            </div>
                            <div className={styles.formGroup}>
                                <label className={styles.label}>Password</label>
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => { setPassword(e.target.value); setFieldErrors(f => ({ ...f, password: null })); setBadLogin(false) }}
                                    className={`${styles.input} ${fieldErrors.password || badLogin ? styles.inputError : ''}`}
                                    placeholder="minimum 6 characters"
                                    required
                                    minLength={6}
                                />
                                {fieldErrors.password && <p className={styles.fieldError}>{fieldErrors.password}</p>}
                            </div>
                            {error && (
                                <p className={styles.error}>{error}</p>
                            )}
                            <button
                                type="submit"
                                className={styles.submitBtn}
                                disabled={loading}
                            >
                                {loading
                                    ? 'Loading...'
                                    : mode === 'signup' ? 'Create Account' : 'Sign In'}
                            </button>
                        </form>

                        {mode === 'signin' && (
                            <p className={styles.toggle}>
                                <button
                                    type="button"
                                    className={styles.toggleBtn}
                                    onClick={() => {
                                        setForgotPassword(true)
                                        clearErrors()
                                    }}
                                >
                                    Forgot Password?
                                </button>
                            </p>
                        )}

                        <p className={styles.toggle}>
                            {mode === 'signup'
                                ? 'Already Have an Account? '
                                : 'No Account Yet? '}
                            <button
                                type="button"
                                className={styles.toggleBtn}
                                onClick={() => {
                                    setMode(mode === 'signup' ? 'signin' : 'signup')
                                    clearErrors()
                                }}
                            >
                                {mode === 'signup' ? 'Sign In' : 'Create Account'}
                            </button>
                        </p>
                    </>
                )}
            </div>
        </div>
    )
}