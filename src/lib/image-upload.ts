import { supabase } from './supabase'

/** Center-crop + resize an image file in the browser before upload. */
export async function resizeImage(
  file: File,
  maxSize: number,
  square = false
): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.')
  if (file.size > 10 * 1024 * 1024) throw new Error('Image is too large (max 10 MB).')
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const sx = square ? (bitmap.width - side) / 2 : 0
  const sy = square ? (bitmap.height - side) / 2 : 0
  const sw = square ? side : bitmap.width
  const sh = square ? side : bitmap.height
  const scale = Math.min(1, maxSize / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sw * scale))
  canvas.height = Math.max(1, Math.round(sh * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process this image.')
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85)
  )
  if (!blob) throw new Error('Could not process this image.')
  return blob
}

/** Upload to own folder in a public bucket; returns the public URL. */
export async function uploadOwnImage(
  bucket: 'avatars' | 'ad-images',
  file: File,
  maxSize: number,
  square = false
): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in first.')
  const blob = await resizeImage(file, maxSize, square)
  const path = `${auth.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

/** Upload a new profile photo and save it on the profile row. */
export async function uploadAvatar(file: File): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in first.')
  const url = await uploadOwnImage('avatars', file, 512, true)
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: url })
    .eq('id', auth.user.id)
  if (error) throw new Error(error.message)
  return url
}

export async function setDefaultAvatar(url: string): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in first.')
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: url })
    .eq('id', auth.user.id)
  if (error) throw new Error(error.message)
  return url
}

export async function removeAvatar(): Promise<void> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in first.')
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', auth.user.id)
  if (error) throw new Error(error.message)
}
