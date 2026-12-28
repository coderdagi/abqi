import { useEffect, useState } from 'react'
import { Pencil, Plus, ShieldCheck, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  createChild,
  deleteChild,
  fetchMyChildren,
  updateChild,
  type Child,
} from '@/lib/children'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { PageHero } from '@/components/dashboard/page-hero'

type FormState = {
  name: string
  grade: string
  birthYear: string
  subjects: string
  consent: string
}

const emptyForm: FormState = {
  name: '',
  grade: '',
  birthYear: '',
  subjects: '',
  consent: '',
}

export function ChildrenPage() {
  const { t } = useI18n()
  const [children, setChildren] = useState<Child[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [pendingDelete, setPendingDelete] = useState<Child | null>(null)

  function load() {
    setStatus('loading')
    fetchMyChildren().then((result) => {
      setChildren(result.children)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: the state already starts as 'loading', so the effect only
  // needs to kick off the fetch — it must not call setState synchronously.
  useEffect(() => {
    let cancelled = false
    fetchMyChildren().then((result) => {
      if (cancelled) return
      setChildren(result.children)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  function openAdd() {
    setEditingId(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  function openEdit(child: Child) {
    setEditingId(child.id)
    setForm({
      name: child.name,
      grade: child.grade ?? '',
      birthYear: child.birthYear != null ? String(child.birthYear) : '',
      subjects: (child.subjects ?? []).join(', '),
      consent: child.consent ?? '',
    })
    setDialogOpen(true)
  }

  async function save() {
    const name = form.name.trim()
    if (!name) return toast.error(t('children.name_required'))
    const payload = {
      name,
      grade: form.grade.trim() || null,
      birthYear: form.birthYear ? Number(form.birthYear) : null,
      subjects: form.subjects
        .split(',')
        .map((subject) => subject.trim())
        .filter(Boolean),
      consent: form.consent.trim() || null,
    }
    const isEdit = editingId !== null
    setSaving(true)
    const result = isEdit
      ? await updateChild(editingId, payload)
      : await createChild(payload)
    setSaving(false)
    if (result.error || !result.child) {
      toast.error(result.error ?? t('children.save_error'))
      return
    }
    toast.success(
      isEdit
        ? t('children.updated_toast', { name })
        : t('children.added_toast', { name })
    )
    setDialogOpen(false)
    load()
  }

  async function removeChild() {
    const child = pendingDelete
    setPendingDelete(null)
    if (!child) return
    const { error: deleteError } = await deleteChild(child.id)
    if (deleteError) {
      toast.error(deleteError)
      return
    }
    toast.success(t('children.removed_toast', { name: child.name }))
    load()
  }

  return (
    <>
      <PageHero art='family'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            {t('children.family')}
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            {t('children.title')}
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            {t('children.sub')}
          </p>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'loading' ? (
          <LoadingState rows={3} />
        ) : status === 'error' ? (
          <EmptyState
            tone='error'
            title={t('children.load_error')}
            description={error ?? undefined}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{
              label: t('state.go_dashboard'),
              to: '/dashboard',
            }}
          />
        ) : children.length === 0 ? (
          <EmptyState
            title={t('children.empty_title')}
            description={t('children.empty_next')}
            action={{ label: t('children.add_child'), onClick: openAdd }}
            secondaryAction={{
              label: t('state.find_teacher'),
              to: '/teachers',
            }}
          />
        ) : (
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {children.map((child) => (
              <Card key={child.id}>
                <CardHeader>
                  <div className='flex items-start justify-between gap-3'>
                    <CardTitle className='flex items-center gap-2'>
                      <span className='grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary'>
                        <Users className='size-4' />
                      </span>
                      {child.name} · {child.grade}
                    </CardTitle>
                    <div className='flex shrink-0 gap-1'>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={t('children.edit_aria', { name: child.name })}
                        onClick={() => openEdit(child)}
                      >
                        <Pencil className='size-4' />
                      </Button>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={t('children.remove_aria', { name: child.name })}
                        onClick={() => setPendingDelete(child)}
                      >
                        <X className='size-4' />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <p className='text-sm text-muted-foreground'>
                    {t('children.born', { year: child.birthYear ?? '' })} · {(child.subjects ?? []).join(', ')}
                  </p>
                  <Badge className='bg-tint-mint text-success'>
                    {child.consent}
                  </Badge>
                </CardContent>
              </Card>
            ))}

            <button
              type='button'
              onClick={openAdd}
              className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-muted-foreground transition-colors hover:border-teal/40 hover:text-foreground'
            >
              <span className='grid size-10 shrink-0 place-items-center rounded-full bg-teal/5 text-teal'>
                <Plus className='size-5' />
              </span>
              <span className='font-medium'>{t('children.add_child')}</span>
              <span className='text-sm'>{t('children.one_per_child')}</span>
            </button>
          </div>
        )}

        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>{t('children.safety_title')}</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                {t('children.safety_sub')}
              </p>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Add / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingId ? t('children.edit_title') : t('children.add_a_child')}
            </DialogTitle>
            <DialogDescription>
              {t('children.dialog_sub')}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-3'>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-name'>
                {t('children.full_name')}
              </label>
              <Input
                id='child-name'
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder={t('children.name_ph')}
              />
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <label className='text-sm font-medium' htmlFor='child-grade'>
                  {t('children.grade')}
                </label>
                <Input
                  id='child-grade'
                  value={form.grade}
                  onChange={(event) =>
                    setForm({ ...form, grade: event.target.value })
                  }
                  placeholder={t('children.grade_ph')}
                />
              </div>
              <div className='space-y-1.5'>
                <label className='text-sm font-medium' htmlFor='child-year'>
                  {t('children.birth_year')}
                </label>
                <Input
                  id='child-year'
                  inputMode='numeric'
                  value={form.birthYear}
                  onChange={(event) =>
                    setForm({ ...form, birthYear: event.target.value })
                  }
                  placeholder={t('children.year_ph')}
                />
              </div>
            </div>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-subjects'>
                {t('children.subjects_label')}
              </label>
              <Input
                id='child-subjects'
                value={form.subjects}
                onChange={(event) =>
                  setForm({ ...form, subjects: event.target.value })
                }
                placeholder={t('children.subjects_ph')}
              />
            </div>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-consent'>
                {t('children.consent_label')}
              </label>
              <Input
                id='child-consent'
                value={form.consent}
                onChange={(event) =>
                  setForm({ ...form, consent: event.target.value })
                }
                placeholder={t('children.consent_ph')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={save} disabled={saving}>
              {editingId ? t('children.save_changes') : t('children.add_child')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove confirmation */}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={t('children.remove_title', { name: pendingDelete?.name ?? '' })}
        desc={t('children.remove_desc')}
        confirmText={t('children.remove_confirm')}
        destructive
        handleConfirm={removeChild}
      />
    </>
  )
}
