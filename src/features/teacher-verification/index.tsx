import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BadgeCheck,
  CheckCircle2,
  Circle,
  Eye,
  FileUp,
  Lock,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/lib/i18n'
import {
  completionPercent,
  deleteTeacherDocument,
  fetchOwnDocuments,
  signedDocumentUrl,
  submitTeacherVerification,
  uploadTeacherDocument,
  verificationChecklist,
  type DocType,
  type TeacherDocument,
} from '@/lib/teacher-verification'
import { fetchOwnTeacherRow, type Teacher } from '@/lib/teachers'
import { fetchOwnProfile } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

const SINGLETON_SLOTS: DocType[] = ['id_front', 'id_back', 'selfie_id', 'cv']
const MULTI_SLOTS: DocType[] = ['certificate', 'other']
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp'

/**
 * Teacher verification page: profile completion checklist + private
 * document upload (ID front/back, selfie holding ID, CV, certificates)
 * + submit for staff review. Status: missing / pending / verified /
 * rejected (with the admin's reason). Documents are private — staff
 * only, signed URLs, never public.
 */
export function TeacherVerificationPage() {
  const { t } = useI18n()
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [teacher, setTeacher] = useState<Teacher | null>(null)
  const [documents, setDocuments] = useState<TeacherDocument[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({})

  async function load() {
    const [profile, own, docs] = await Promise.all([
      fetchOwnProfile(),
      fetchOwnTeacherRow(),
      fetchOwnDocuments(),
    ])
    setRole(profile?.role ?? null)
    setTeacher(own)
    setDocuments(docs.documents)
    setLoading(false)
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchOwnProfile(),
      fetchOwnTeacherRow(),
      fetchOwnDocuments(),
    ]).then(([profile, own, docs]) => {
      if (cancelled) return
      setRole(profile?.role ?? null)
      setTeacher(own)
      setDocuments(docs.documents)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const checklist = verificationChecklist(teacher, documents)
  const percent = completionPercent(checklist)
  const missing = checklist.filter((item) => !item.done)
  const status = teacher?.verificationStatus ?? 'missing'

  async function onFile(
    docType: DocType,
    file: File | undefined,
    existing?: TeacherDocument | null
  ) {
    if (!file) return
    setBusy(docType + (existing?.id ?? ''))
    const result = await uploadTeacherDocument(docType, file, existing)
    setBusy(null)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(t('verify.upload_done'))
    await load()
  }

  async function onDelete(doc: TeacherDocument) {
    setBusy(doc.id)
    const result = await deleteTeacherDocument(doc)
    setBusy(null)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(t('verify.delete_done'))
    await load()
  }

  async function onView(doc: TeacherDocument) {
    const result = await signedDocumentUrl(doc)
    if (result.error || !result.url) {
      toast.error(result.error ?? 'Could not open document.')
      return
    }
    window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  async function onSubmit() {
    setBusy('submit')
    const result = await submitTeacherVerification()
    setBusy(null)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(t('verify.submit_done'))
    await load()
  }

  function docRow(doc: TeacherDocument) {
    return (
      <div
        key={doc.id}
        className='flex flex-wrap items-center gap-2 rounded-xl border p-3'
      >
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-medium'>
            {doc.fileName || t(`verify.doc.${doc.docType}`)}
          </p>
          <p className='text-xs text-muted-foreground'>
            {doc.status === 'accepted'
              ? t('verify.accepted')
              : t('verify.uploaded')}{' '}
            · {(doc.sizeBytes / 1024).toFixed(0)} KB ·{' '}
            {new Date(doc.updatedAt).toLocaleDateString()}
          </p>
        </div>
        <Button size='sm' variant='outline' onClick={() => onView(doc)}>
          <Eye className='size-4' /> {t('verify.view')}
        </Button>
        <Button
          size='sm'
          variant='outline'
          disabled={busy === doc.id}
          onClick={() => onDelete(doc)}
        >
          <Trash2 className='size-4' /> {t('verify.delete')}
        </Button>
      </div>
    )
  }

  function filePicker(
    key: string,
    label: string,
    onPick: (file: File | undefined) => void
  ) {
    return (
      <>
        <input
          ref={(el) => {
            fileInputs.current[key] = el
          }}
          type='file'
          accept={ACCEPT}
          className='hidden'
          onChange={(event) => {
            onPick(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <Button
          size='sm'
          disabled={busy !== null}
          onClick={() => fileInputs.current[key]?.click()}
        >
          <FileUp className='size-4' /> {label}
        </Button>
      </>
    )
  }

  return (
    <>
      <Header />
      <Main className='space-y-4 pb-24'>
        <div>
          <h1 className='flex items-center gap-2 text-2xl font-bold'>
            <BadgeCheck className='size-6 text-primary' />
            {t('verify.title')}
          </h1>
          <p className='mt-1 max-w-2xl text-sm text-muted-foreground'>
            {t('verify.subtitle')}
          </p>
        </div>

        {loading ? (
          <Skeleton className='h-64 w-full rounded-2xl' />
        ) : role !== 'teacher' ? (
          <Card>
            <CardContent className='py-8 text-center text-sm text-muted-foreground'>
              {t('verify.only_teachers')}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardContent className='space-y-2 py-4'>
                <div className='flex flex-wrap items-center gap-2'>
                  <Badge
                    variant={
                      status === 'verified'
                        ? 'default'
                        : status === 'rejected'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {t(`verify.status.${status}`)}
                  </Badge>
                  <span className='text-sm text-muted-foreground'>
                    {percent}% {t('verify.complete')}
                  </span>
                </div>
                <div className='h-2 overflow-hidden rounded-full bg-muted'>
                  <div
                    className='h-full rounded-full bg-primary transition-all'
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className='text-sm text-muted-foreground'>
                  {t(`verify.status.${status}_body`)}
                </p>
                {status === 'rejected' &&
                  teacher?.verificationRejectionReason && (
                    <p className='rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm'>
                      <span className='font-medium'>{t('verify.reason')}: </span>
                      {teacher.verificationRejectionReason}
                    </p>
                  )}
                <p className='flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-5 text-muted-foreground'>
                  <Lock className='mt-0.5 size-4 shrink-0 text-primary' />
                  {t('verify.privacy')}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('verify.checklist')}</CardTitle>
              </CardHeader>
              <CardContent className='space-y-2'>
                {checklist.map((item) => (
                  <p key={item.key} className='flex items-center gap-2 text-sm'>
                    {item.done ? (
                      <CheckCircle2 className='size-4 shrink-0 text-primary' />
                    ) : (
                      <Circle className='size-4 shrink-0 text-muted-foreground' />
                    )}
                    <span className={item.done ? '' : 'text-muted-foreground'}>
                      {t(`verify.check.${item.key}`)}
                    </span>
                  </p>
                ))}
                <Button asChild variant='outline' className='mt-2'>
                  <Link to='/settings'>{t('verify.edit_profile')}</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('verify.documents')}</CardTitle>
                <p className='text-xs text-muted-foreground'>
                  {t('verify.file_hint')}
                </p>
              </CardHeader>
              <CardContent className='space-y-5'>
                {SINGLETON_SLOTS.map((docType) => {
                  const doc = documents.find((d) => d.docType === docType)
                  return (
                    <div key={docType} className='space-y-2'>
                      <p className='flex flex-wrap items-center gap-2 text-sm font-medium'>
                        {t(`verify.doc.${docType}`)}
                        <Badge variant='secondary'>
                          {t('verify.doc.required')}
                        </Badge>
                        {!doc && (
                          <span className='text-xs font-normal text-muted-foreground'>
                            {t('verify.not_uploaded')}
                          </span>
                        )}
                      </p>
                      {doc && docRow(doc)}
                      {filePicker(
                        docType,
                        doc ? t('verify.replace') : t('verify.upload'),
                        (file) => onFile(docType, file, doc ?? null)
                      )}
                    </div>
                  )
                })}
                {MULTI_SLOTS.map((docType) => (
                  <div key={docType} className='space-y-2'>
                    <p className='flex flex-wrap items-center gap-2 text-sm font-medium'>
                      {t(`verify.doc.${docType}`)}
                      <Badge variant='outline'>
                        {t('verify.doc.optional')}
                      </Badge>
                    </p>
                    {documents
                      .filter((d) => d.docType === docType)
                      .map(docRow)}
                    {filePicker(docType, t('verify.add'), (file) =>
                      onFile(docType, file, null)
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {status !== 'verified' && (
              <div className='space-y-2'>
                {missing.length > 0 && (
                  <p className='text-sm text-muted-foreground'>
                    {t('verify.missing_first')}{' '}
                    {missing
                      .map((item) => t(`verify.check.${item.key}`))
                      .join(', ')}
                  </p>
                )}
                <Button
                  size='lg'
                  className='w-full sm:w-auto'
                  disabled={missing.length > 0 || busy === 'submit'}
                  onClick={onSubmit}
                >
                  {busy === 'submit'
                    ? t('verify.submitting')
                    : t('verify.submit')}
                </Button>
              </div>
            )}
          </>
        )}
      </Main>
    </>
  )
}
