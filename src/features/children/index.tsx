import { useState } from 'react'
import { Pencil, Plus, ShieldCheck, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { apiDelete, apiPatch, apiPost } from '@/lib/api'
import { children as seedChildren, type Child } from '@/lib/db'
import { mutate } from '@/lib/mutate'
import { useLive } from '@/lib/use-live'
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
import { ConfirmDialog } from '@/components/confirm-dialog'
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
  // Bumped after every successful write so useLive refetches the list.
  const [tick, setTick] = useState(0)
  // Live family accounts from the API, seed children when offline.
  const children = useLive<Child[]>(`/children?r=${tick}`, seedChildren)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [pendingDelete, setPendingDelete] = useState<Child | null>(null)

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

  function save() {
    const name = form.name.trim()
    if (!name) return toast.error('Name is required')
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
    mutate(
      () =>
        isEdit
          ? apiPatch(`/children/${editingId}`, payload)
          : apiPost('/children', payload),
      () =>
        toast.success(
          isEdit
            ? `Editing ${name}'s account (preview)`
            : 'Add a child account (preview)'
        )
    )
      .then((result) => {
        if (result) {
          toast.success(
            isEdit
              ? `${name}'s account updated`
              : `${name} added to your family`
          )
          setTick((t) => t + 1)
        }
        setDialogOpen(false)
      })
      .catch(() => toast.error('Could not save the account'))
  }

  function removeChild() {
    const child = pendingDelete
    if (!child) return
    mutate(
      () => apiDelete(`/children/${child.id}`),
      () => toast.success(`Removing ${child.name}'s account (preview)`)
    )
      .then((result) => {
        if (result) {
          toast.success(`${child.name}'s account removed`)
          setTick((t) => t + 1)
        }
      })
      .catch((error) =>
        toast.error(
          error?.status === 409
            ? 'This child has bookings — cancel them first'
            : 'Could not remove this account'
        )
      )
    setPendingDelete(null)
  }

  return (
    <>
      <PageHero art='family'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Family
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            Children accounts
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            Add children, record consent, and manage their lessons.
          </p>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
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
                      aria-label={`Edit ${child.name}`}
                      onClick={() => openEdit(child)}
                    >
                      <Pencil className='size-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={`Remove ${child.name}`}
                      onClick={() => setPendingDelete(child)}
                    >
                      <X className='size-4' />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className='space-y-3'>
                <p className='text-sm text-muted-foreground'>
                  Born {child.birthYear} · {(child.subjects ?? []).join(', ')}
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
            <span className='font-medium'>Add child</span>
            <span className='text-sm'>
              One account per child, managed by you
            </span>
          </button>
        </div>

        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Safety during lessons</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                A parent receives every class link and an adult stays nearby
                during lessons. Nothing is recorded without your consent.
              </p>
            </div>
          </CardContent>
        </Card>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>

      {/* Add / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit child account' : 'Add a child'}
            </DialogTitle>
            <DialogDescription>
              One account per child — used for bookings, lessons and consent
              records.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-3'>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-name'>
                Full name
              </label>
              <Input
                id='child-name'
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder='e.g. Hana Mekonnen'
              />
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <label className='text-sm font-medium' htmlFor='child-grade'>
                  Grade
                </label>
                <Input
                  id='child-grade'
                  value={form.grade}
                  onChange={(event) =>
                    setForm({ ...form, grade: event.target.value })
                  }
                  placeholder='e.g. Grade 7'
                />
              </div>
              <div className='space-y-1.5'>
                <label className='text-sm font-medium' htmlFor='child-year'>
                  Birth year
                </label>
                <Input
                  id='child-year'
                  inputMode='numeric'
                  value={form.birthYear}
                  onChange={(event) =>
                    setForm({ ...form, birthYear: event.target.value })
                  }
                  placeholder='e.g. 2014'
                />
              </div>
            </div>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-subjects'>
                Subjects (comma separated)
              </label>
              <Input
                id='child-subjects'
                value={form.subjects}
                onChange={(event) =>
                  setForm({ ...form, subjects: event.target.value })
                }
                placeholder='Mathematics, English'
              />
            </div>
            <div className='space-y-1.5'>
              <label className='text-sm font-medium' htmlFor='child-consent'>
                Consent record
              </label>
              <Input
                id='child-consent'
                value={form.consent}
                onChange={(event) =>
                  setForm({ ...form, consent: event.target.value })
                }
                placeholder='e.g. Consent recorded · 18 Dec 2026'
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>
              {editingId ? 'Save changes' : 'Add child'}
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
        title={`Remove ${pendingDelete?.name ?? ''}?`}
        desc='The account and its consent record are removed. Bookings must be cancelled before a child can be removed.'
        confirmText='Remove account'
        destructive
        handleConfirm={removeChild}
      />
    </>
  )
}
