import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SectionCard, StatusBadge } from './components'

interface ManualAccount {
  id: string
  name: string
  username: string
  role: string
  phone: string | null
  is_disabled: boolean
  must_change_password: boolean
}
interface Credentials { username: string; temporary_password: string }

async function callAdmin(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke('admin-create-user', { body })
  if (error) {
    let msg = ''
    const ctx = (error as { context?: Response }).context
    if (ctx) { try { msg = ((await ctx.clone().json()) as { error?: string }).error ?? '' } catch { /* ignore */ } }
    throw new Error(msg || 'Request failed')
  }
  return data as Record<string, unknown>
}

/** Owner/admin: manually create student/parent/teacher username+password accounts. */
export function ManualAccounts() {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [role, setRole] = useState('learner')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [creds, setCreds] = useState<Credentials | null>(null)
  const [accounts, setAccounts] = useState<ManualAccount[]>([])

  async function load() {
    const { data } = await supabase.from('profiles')
      .select('id,name,username,role,phone,is_disabled,must_change_password')
      .not('username', 'is', null).order('created_at', { ascending: false })
    setAccounts((data as ManualAccount[]) ?? [])
  }
  useEffect(() => { load() }, [])

  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setCreds(null)
    try {
      const r = await callAdmin({ action: 'create', name, username, role, phone: phone || undefined })
      setCreds({ username: String(r.username), temporary_password: String(r.temporary_password) })
      setName(''); setUsername(''); setPhone('')
      toast.success('Account created — give them the password below, it is shown once')
      load()
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not create account') }
    setBusy(false)
  }

  async function act(action: string, a: ManualAccount) {
    setBusy(true)
    try {
      const r = await callAdmin({ action, user_id: a.id })
      if (action === 'reset_password')
        setCreds({ username: a.username, temporary_password: String(r.temporary_password) })
      toast.success(action === 'reset_password' ? 'New temporary password below — shown once' : 'Done')
      load()
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed') }
    setBusy(false)
  }

  return (
    <SectionCard title='Create account manually'
      description='Student, parent or teacher with username + temporary password. They must change it at first login. The owner is one fixed account — it cannot be created, changed, disabled or deleted here.'>
      <form onSubmit={create} className='grid gap-3 sm:grid-cols-2 lg:grid-cols-5'>
        <Input placeholder='Full name' value={name} onChange={(e) => setName(e.target.value)} required />
        <Input placeholder='Username (e.g. abebe.k)' value={username} onChange={(e) => setUsername(e.target.value)} required />
        <select value={role} onChange={(e) => setRole(e.target.value)}
          className='h-10 rounded-md border bg-background px-3 text-sm' aria-label='Role'>
          <option value='learner'>Student</option>
          <option value='parent'>Parent</option>
          <option value='teacher'>Teacher</option>
        </select>
        <Input placeholder='Phone (optional)' value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Button type='submit' disabled={busy}>{busy ? 'Creating…' : 'Create account'}</Button>
      </form>

      {creds && (
        <div className='mt-4 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm'>
          <p className='font-medium'>Give these credentials — password shown once:</p>
          <p className='mt-2'>Username: <code className='font-semibold'>{creds.username}</code></p>
          <p>Temporary password: <code className='font-semibold'>{creds.temporary_password}</code></p>
          <Button size='sm' variant='outline' className='mt-3' onClick={() => {
            navigator.clipboard.writeText(`Abqi login\nUsername: ${creds.username}\nTemporary password: ${creds.temporary_password}\nSite: https://abqi.org.et/sign-in`)
            toast.success('Copied')
          }}>Copy credentials</Button>
        </div>
      )}

      {accounts.length > 0 && (
        <div className='mt-5 space-y-2'>
          {accounts.map((a) => (
            <div key={a.id} className='flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm'>
              <span className='font-medium'>{a.name}</span>
              <code className='text-muted-foreground'>@{a.username}</code>
              <StatusBadge>{a.role}</StatusBadge>
              {a.is_disabled && <StatusBadge tone='danger'>disabled</StatusBadge>}
              {a.must_change_password && <StatusBadge tone='warning'>must change password</StatusBadge>}
              {a.role === 'owner' ? (
                <span className='ms-auto text-xs text-muted-foreground'>Owner — fixed, cannot be changed</span>
              ) : (
                <span className='ms-auto flex gap-2'>
                  <Button size='sm' variant='outline' disabled={busy} onClick={() => act('reset_password', a)}>Reset password</Button>
                  <Button size='sm' variant='outline' disabled={busy}
                    onClick={() => act(a.is_disabled ? 'enable' : 'disable', a)}>
                    {a.is_disabled ? 'Enable' : 'Disable'}
                  </Button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
