import { useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { avatarOrDefault, defaultAvatars } from '@/lib/default-images'
import { removeAvatar, setDefaultAvatar, uploadAvatar } from '@/lib/image-upload'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'

export function AvatarUpload({
  name,
  avatarUrl,
  onChange,
}: {
  name: string
  avatarUrl: string
  onChange: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const url = await uploadAvatar(file)
      onChange(url)
      toast.success('Profile photo updated')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function chooseDefault(url: string) {
    setBusy(true)
    try {
      onChange(await setDefaultAvatar(url))
      toast.success('Profile image updated')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save image')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await removeAvatar()
      onChange('')
      toast.success('Profile photo removed')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove photo')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='space-y-4 rounded-2xl border bg-card p-4'>
      <div className='flex items-center gap-4'>
      <Avatar className='size-20'>
        <AvatarImage src={avatarOrDefault(avatarUrl, name)} alt={name} />
        <AvatarFallback className='text-xl'>{initials || 'AB'}</AvatarFallback>
      </Avatar>
      <div className='space-y-2'>
        <p className='font-medium'>Profile photo</p>
        <p className='text-sm text-muted-foreground'>
          Upload your own photo, or pick a default below. Shown on your
          profile, ads and bookings.
        </p>
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <Camera className='size-4' /> {busy ? 'Uploading…' : 'Upload photo'}
          </Button>
          {avatarUrl && (
            <Button type='button' size='sm' variant='outline' disabled={busy} onClick={remove}>
              <Trash2 className='size-4' /> Remove
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type='file'
          accept='image/jpeg,image/png,image/webp'
          className='hidden'
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>
      </div>
      <div>
        <p className='mb-2 text-sm font-medium'>🎨 Choose a default image</p>
        <div className='grid grid-cols-6 gap-2 sm:grid-cols-12'>
          {defaultAvatars.map((a) => (
            <button
              key={a.id}
              type='button'
              disabled={busy}
              aria-label={a.label}
              onClick={() => chooseDefault(a.url)}
              className={`overflow-hidden rounded-full ring-offset-2 transition hover:scale-105 ${avatarUrl === a.url ? 'ring-2 ring-primary' : ''}`}
            >
              <img src={a.url} alt={a.label} className='aspect-square w-full object-cover' loading='lazy' />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
