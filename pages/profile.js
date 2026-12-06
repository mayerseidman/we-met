import { useState, useEffect, useRef, Fragment } from "react";
import { useRouter } from 'next/router';

import { toast, toastFrom } from '../lib/toast';

import Header from "../components/Header";
import ProfileView from "../components/ProfileView";
import DevModeToggle from "../components/profile/DevModeToggle";
import FormField from "../components/profile/FormField";
import PhotoUpload from "../components/profile/PhotoUpload";
import SubmitButton from "../components/profile/SubmitButton";
import { useStorage } from "../hooks/useStorage";
import { saveUserProfile, uploadAvatar } from '../lib/db'

import styles from "../styles/pages/Profile.module.scss";

import { 
    hasContact,
    isValidPhone, 
    FORM_FIELDS, 
    SAMPLE_DATA, 
    PLACEHOLDER_HEADSHOT, 
    EMPTY_PROFILE, 
    DEV_MODE_OPTIONS 
} from '../constants/constants';

// ══════════════════════════════════════════════════════════════
// ProfilePage Component
// ══════════════════════════════════════════════════════════════
// Main profile page with edit form and view mode
//
// NOTE: user/authLoading come from props (set by _app.js), not from
// calling useAuth() again here. _app.js already computes the live,
// correct auth state once — calling useAuth() a second time created
// a second independent session-read, which could drift out of sync
// with the first (especially right after sign-in/sign-out, where
// timing matters). Always consume the prop, never re-derive it.

// 412-427-3243 style for 10-digit numbers; leave international (+…) and longer numbers as typed
const formatPhone = (raw) => {
    if (raw.trim().startsWith('+')) return raw;
    const d = raw.replace(/\D/g, '');
    if (d.length > 10) return raw;
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
};

export default function ProfilePage({ user, authLoading }) {
    const { isReady, profile, saveProfile } = useStorage();
    const [editingProfile, setEditingProfile] = useState(EMPTY_PROFILE);
    const [photoPreview, setPhotoPreview] = useState(null);
    const [initialProfile, setInitialProfile] = useState(null);
    const [hasChanges, setHasChanges] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [buttonState, setButtonState] = useState('default');
    const [showErrors, setShowErrors] = useState(false)
    const [devMode, setDevMode] = useState({
        newUser: false,
        hasInfo: false,
        hasPhoto: false,
        isEditing: false,
        showErrors: false,
        isSaving: false,
        isSaved: false,
    });

    const isSavingRef = useRef(false)
    const [touched, setTouched] = useState({});

    const handleBlur = (field) => {
      setTouched(prev => ({ ...prev, [field]: true }));
    };

    const effectiveButtonState = devMode.isSaving ? 'saving' : devMode.isSaved ? 'saved' : buttonState;

    useEffect(() => {
       const handleProfileViewRequest = () => {
           if (profile && !devMode.isEditing) {
               setIsEditing(false);
           }
       };
       
       window.addEventListener('profileViewRequest', handleProfileViewRequest);
       return () => window.removeEventListener('profileViewRequest', handleProfileViewRequest);
    }, [profile, devMode.isEditing]);


    useEffect(() => {
        if (isSavingRef.current) return

        if (devMode.newUser) {
            const data = devMode.hasInfo
                ? { ...SAMPLE_DATA, photo: devMode.hasPhoto ? PLACEHOLDER_HEADSHOT : null }
                : { ...EMPTY_PROFILE };
            setEditingProfile(data);
            setInitialProfile(null);
            setPhotoPreview(devMode.hasInfo && devMode.hasPhoto ? PLACEHOLDER_HEADSHOT : null);
            setIsEditing(true);
            return;
        }

        if (!devMode.newUser && (devMode.hasInfo || devMode.hasPhoto || devMode.isEditing)) {
            const data = {
                ...SAMPLE_DATA,
                photo: devMode.hasPhoto ? PLACEHOLDER_HEADSHOT : null,
            };
            setEditingProfile(data);
            setInitialProfile(data);
            setPhotoPreview(devMode.hasPhoto ? PLACEHOLDER_HEADSHOT : null);
            setIsEditing(devMode.isEditing);
            return;
        }

        if (profile) {
            const profileData = {
                name: profile.name || "",
                phone: profile.phone || "",
                instagram: profile.instagram || "",
                location: profile.location || "",
                about: profile.about || "",
                photo: profile.photo || null,
            };
            setEditingProfile(profileData);
            setInitialProfile(profileData);
            setPhotoPreview(profile.photo || null);
            if (!isSavingRef.current) setIsEditing(false);  // ← add this back but guarded
            return;
        }

        setEditingProfile(EMPTY_PROFILE);
        setInitialProfile(null);
        setPhotoPreview(null);
        setIsEditing(true);

    }, [profile, devMode.newUser, devMode.hasInfo, devMode.hasPhoto, devMode.isEditing]);

    useEffect(() => {
        if (!initialProfile) {
            setHasChanges(!!(editingProfile.name && hasContact(editingProfile)));
        } else {
            setHasChanges(JSON.stringify(editingProfile) !== JSON.stringify(initialProfile));
        }
    }, [editingProfile, initialProfile]);

    const handleChange = (e) => {
        const { name } = e.target;
        let { value } = e.target;
        if (name === 'about' && value.length > 60) {
            value = value.slice(0, 60);
        }
        setEditingProfile(prev => {
            // Only format while typing forward, so backspace works naturally
            if (name === 'phone' && value.length > (prev.phone || '').length) {
                return { ...prev, phone: formatPhone(value) };
            }
            return { ...prev, [name]: value };
        });
    };

    const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

    const handlePhotoChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
            toast('Please choose a JPG, PNG or WebP file.');
            e.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setPhotoPreview(reader.result);
            setEditingProfile(prev => ({ ...prev, photo: reader.result }));
        };
        reader.readAsDataURL(file);
    };

    const handleRemovePhoto = () => {
        setPhotoPreview(null);
        setEditingProfile(prev => ({ ...prev, photo: null }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!isFormValid) {
            setShowErrors(true)
            return
        }
        isSavingRef.current = true
        setButtonState('saving')
        const saveStart = Date.now()

        // Tidy the name: trim ends + collapse double spaces. Keep their capitalization as typed.
        const cleaned = {
            ...editingProfile,
            name: editingProfile.name.trim().replace(/\s+/g, ' '),
            about: (editingProfile.about || '').slice(0, 60),
        }
        setEditingProfile(cleaned)

        try {
            const success = await saveProfile({
                ...cleaned,
                photoUrl: cleaned.photo ? (profile?.photoUrl || null) : null,
            })

            if (success) {
                if (user) {
                    const syncToCloud = async () => {
                        let profileToSave = { ...cleaned }
                        if (cleaned.photo && cleaned.photo.startsWith('data:')) {
                            const { url } = await uploadAvatar(user.id, cleaned.photo)
                            if (url) {
                                profileToSave.photo = url
                                await saveProfile({ ...cleaned, photoUrl: url })
                            }
                        }
                        const { success: cloudSuccess, error } = await saveUserProfile(user.id, profileToSave)
                    }
                    syncToCloud().catch((err) => console.error('Cloud sync failed:', err))
                }

                const wasNewProfile = !initialProfile
                const elapsed = Date.now() - saveStart
                const remaining = Math.max(0, 800 - elapsed)
                setTimeout(() => {
                    setButtonState('saved')
                    setInitialProfile(cleaned)
                    setShowErrors(false)
                    setTimeout(() => setIsEditing(false), 1200)
                    setTimeout(() => {
                        if (wasNewProfile) toastFrom('profileCreated')
                            else toastFrom('profileUpdated')
                    }, 1400)

                    setTimeout(() => {
                        setButtonState('default')
                        isSavingRef.current = false
                    }, 4000)
                }, remaining)
            } else {
                alert("Failed to save profile. Please try again.")
                setButtonState('default')
                isSavingRef.current = false
            }
        } catch (error) {
            console.error("Error saving profile:", error)
            alert("Failed to save profile. Please try again.")
            setButtonState('default')
            isSavingRef.current = false
        }
    }

    const handleClear = () => {
        localStorage.clear();
        setEditingProfile(EMPTY_PROFILE);
        setInitialProfile(null);
        setPhotoPreview(null);
        setIsEditing(true);
        setButtonState('default');
        isSavingRef.current = false
        setDevMode({ 
            newUser: false, 
            hasInfo: false, 
            hasPhoto: false, 
            isEditing: false, 
            showErrors: false,
            isSaving: false,
            isSaved: false,
        });
    };
    const isFormValid = editingProfile.name && hasContact(editingProfile) && hasChanges;
    // Both contact fields left empty (after trying to save, or after leaving both fields)
    const contactMissing =
        (showErrors || devMode.showErrors || (touched.phone && touched.instagram)) &&
        !(editingProfile.phone || '').trim() &&
        !(editingProfile.instagram || '').replace(/^@+/, '').trim();
    
    return (
        <div className={styles.container}>
            <DevModeToggle 
                devMode={devMode} 
                setDevMode={setDevMode} 
                onClear={handleClear}
                options={DEV_MODE_OPTIONS}
            />
            <Header />

            <div className={styles.content}>
                {isEditing ? (
                    <div key="edit" className={styles.editMode}>
                       {/* <div className={styles.appIcon} aria-label="We Met">
                            <img src="/icons/pop/waving-hand-light.svg" alt="" width={56} height={56} />
                        </div>*/}
                        <h1 className={styles.headerTitle}>Profile</h1>
                        {!initialProfile && (
                            <p className={styles.headerSubtitle}>
                                Set up your profile so the people you meet today can find you tomorrow :)
                            </p>
                        )}
                        <form onSubmit={handleSubmit} className={styles.form}>
                            {FORM_FIELDS.map(field => (
                                <Fragment key={field.name}>
                                    {field.name === 'instagram' && (
                                        <div className={`${styles.orDivider} ${contactMissing ? styles.orDividerError : ''}`} aria-hidden="true"><span>or</span></div>
                                    )}
                                    <FormField
                                        field={field}
                                        value={editingProfile[field.name]}
                                        onChange={handleChange}
                                        onBlur={() => handleBlur(field.name)}
                                        showError={(devMode.showErrors || showErrors) || touched[field.name]}
                                        contactMissing={contactMissing}
                                    />
                                </Fragment>
                            ))}
                            <PhotoUpload
                                photoPreview={photoPreview}
                                onPhotoChange={handlePhotoChange}
                                onRemovePhoto={handleRemovePhoto}
                                showError={devMode.showErrors}
                            />
                            <SubmitButton 
                                buttonState={effectiveButtonState}
                                isFormValid={isFormValid} 
                            />
                        </form>
                    </div>
                ) : (
                    <ProfileView 
                        key="view"
                        profile={editingProfile}
                        onEdit={() => setIsEditing(true)}
                        user={user}
                        authLoading={authLoading}
                    />
                )}
            </div>
        </div>
    );
}