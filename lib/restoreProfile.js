import { getUserProfile } from './db'
import { storageManager } from './storage/StorageManager'

// Pulls the user's profile from Supabase into this device and tells
// every screen to refresh. Used right after sign-in.
export async function restoreProfile(userId) {
    const cloud = await getUserProfile(userId)
    if (!cloud) return false
    await storageManager.init()
    await storageManager.saveProfile({
        name: cloud.name || '',
        phone: cloud.phone || '',
        instagram: cloud.instagram || '',
        location: cloud.location || '',
        about: cloud.about || '',
        photo: cloud.photo_url || null,
        photoUrl: cloud.photo_url && cloud.photo_url.startsWith('http') ? cloud.photo_url : null,
    })
    window.dispatchEvent(new Event('wemet:connections-updated'))
    return true
}