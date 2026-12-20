import { useState } from 'react'
import {
  FileArchive,
  FileSpreadsheet,
  FileText,
  File,
  Presentation,
  Search,
  Upload,
  Trash2,
  ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiPost } from '@/lib/api'
import {
  documents as seedDocuments,
  type Document,
  type DocumentKind,
} from '@/lib/db'
import { useLive } from '@/lib/use-live'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DocumentViewer } from './document-viewer'

function formatSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`
  return `${bytes} B`
}

function getKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    pdf: 'PDF',
    doc: 'Word',
    docx: 'Word',
    ppt: 'PowerPoint',
    pptx: 'PowerPoint',
    xls: 'Excel',
    xlsx: 'Excel',
    txt: 'Text',
    zip: 'Archive',
    other: 'Document',
  }
  return labels[kind] ?? 'Document'
}

const ICONS: Record<string, React.ElementType> = {
  pdf: FileText,
  doc: File,
  docx: File,
  ppt: Presentation,
  pptx: Presentation,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  txt: FileText,
  zip: FileArchive,
}

function DocumentIcon({ kind }: { kind: DocumentKind }) {
  const Comp = ICONS[kind] ?? FileText
  return <Comp className='size-5 text-muted-foreground' />
}

const MAX_BYTES = 15 * 1024 * 1024

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function triggerDownload(doc: { fileUrl: string; title: string }) {
  // The API answers with Content-Disposition: attachment — a real file save.
  const a = document.createElement('a')
  a.href = `${doc.fileUrl}?download=1`
  a.download = doc.title
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function DocumentsPage() {
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [showUpload, setShowUpload] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const role = useAuthStore((s) => s.auth.user?.role[0])
  const canManage = role === 'teacher' || role === 'admin' || role === 'owner'

  const all = useLive<Document[]>(`/documents?r=${tick}`, seedDocuments)
  const selected = all.find((d) => d.id === selectedId) ?? null
  const list = query
    ? all.filter(
        (d) =>
          d.title.toLowerCase().includes(query.toLowerCase()) ||
          getKindLabel(d.kind).toLowerCase().includes(query.toLowerCase()) ||
          (d.subject ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : all

  function download(doc: { fileUrl: string; title: string }) {
    triggerDownload(doc)
    toast.success(`Downloading "${doc.title}"`)
    // Refresh the list shortly after so the server-side counter updates.
    window.setTimeout(() => setTick((t) => t + 1), 600)
  }

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault()
    if (!file) {
      toast.error('Choose a PDF or document file first')
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error('File is larger than 15 MB')
      return
    }
    setUploading(true)
    try {
      const buffer = await file.arrayBuffer()
      const created = await apiPost<Document>('/documents', {
        title: title.trim() || file.name.replace(/\.[^.]+$/, ''),
        subject: subject.trim() || undefined,
        fileName: file.name,
        mimeType: file.type || undefined,
        dataBase64: toBase64(buffer),
      })
      toast.success(`Uploaded "${created.title}"`)
      setTitle('')
      setSubject('')
      setFile(null)
      setShowUpload(false)
      setTick((t) => t + 1)
    } catch {
      toast.error('Upload failed — check the file and try again')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(doc: Document) {
    try {
      await apiDelete(`/documents/${doc.id}`)
      toast.success(`Deleted "${doc.title}"`)
      if (selectedId === doc.id) setSelectedId(null)
      setTick((t) => t + 1)
    } catch {
      toast.error('Could not delete the document')
    }
  }

  return (
    <>
      <header className='border-b bg-background/90 px-4 py-5 backdrop-blur sm:px-6 lg:px-10'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='text-sm font-semibold text-teal'>Documents</p>
            <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
              Class materials &amp; documents
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Read PDFs in the browser or download the real files for offline
              study.
            </p>
          </div>
          <div className='flex items-center gap-3'>
            <span className='text-sm text-muted-foreground'>
              {list.length} document{list.length !== 1 ? 's' : ''}
            </span>
            {canManage && (
              <Button size='sm' onClick={() => setShowUpload((v) => !v)}>
                <Upload className='me-1.5 size-4' />{' '}
                {showUpload ? 'Close' : 'Upload'}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='space-y-3 rounded-2xl border bg-card p-3 sm:p-4'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search documents by title, subject or type…'
              className='ps-9'
              aria-label='Search documents'
            />
          </div>
        </div>

        {canManage && showUpload && (
          <form
            onSubmit={handleUpload}
            className='space-y-4 rounded-2xl border bg-card p-4 sm:p-5'
          >
            <div>
              <h2 className='font-semibold'>Upload a document</h2>
              <p className='text-sm text-muted-foreground'>
                PDF, Word, PowerPoint, Excel, text or zip — up to 15 MB.
              </p>
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <label className='space-y-1.5 text-sm'>
                <span className='font-medium'>Title</span>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder='e.g. Grade 8 Maths worksheet'
                />
              </label>
              <label className='space-y-1.5 text-sm'>
                <span className='font-medium'>Subject (optional)</span>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder='e.g. Mathematics'
                />
              </label>
            </div>
            <label className='block space-y-1.5 text-sm'>
              <span className='font-medium'>File</span>
              <Input
                type='file'
                accept='.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,application/pdf'
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className='h-auto py-1.5'
              />
              {file && (
                <span className='block text-xs text-muted-foreground'>
                  {file.name} · {formatSize(file.size)}
                </span>
              )}
            </label>
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={uploading || !file}>
                <Upload className='me-1.5 size-4' />
                {uploading ? 'Uploading…' : 'Upload document'}
              </Button>
              <Button
                type='button'
                variant='outline'
                onClick={() => setShowUpload(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {list.length === 0 ? (
            <div className='col-span-full rounded-2xl border bg-card p-16 text-center'>
              <p className='font-medium'>No documents found</p>
              <p className='mt-1 text-sm text-muted-foreground'>
                Try another search
                {canManage ? ' or upload new material.' : '.'}
              </p>
            </div>
          ) : (
            list.map((doc) => (
              <article
                key={doc.id}
                className='flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50'
                onClick={() => setSelectedId(doc.id)}
              >
                <div className='flex items-center gap-3'>
                  <div className='grid size-10 shrink-0 place-items-center rounded-xl bg-muted/50'>
                    <DocumentIcon kind={doc.kind} />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <h2 className='truncate font-semibold'>{doc.title}</h2>
                    <p className='truncate text-xs text-muted-foreground'>
                      {doc.subject ? `${doc.subject} · ` : ''}
                      {getKindLabel(doc.kind)} · {formatSize(doc.sizeBytes)}
                    </p>
                  </div>
                  <Badge variant='secondary' className='text-xs'>
                    {getKindLabel(doc.kind)}
                  </Badge>
                </div>
                <div className='mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm text-muted-foreground'>
                  <span>{doc.downloadCount} downloads</span>
                  <div className='flex gap-1'>
                    {canManage && (
                      <Button
                        size='sm'
                        variant='ghost'
                        aria-label={`Delete ${doc.title}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleDelete(doc)
                        }}
                      >
                        <Trash2 className='size-4' />
                      </Button>
                    )}
                    <Button
                      size='sm'
                      variant='ghost'
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedId(doc.id)
                      }}
                    >
                      Read
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={(e) => {
                        e.stopPropagation()
                        download(doc)
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        {selected && (
          <DocumentViewer
            document={{
              id: selected.id,
              title: selected.title,
              kind: selected.kind,
              fileUrl: selected.fileUrl,
              sizeBytes: selected.sizeBytes,
              mimeType: selected.mimeType,
              downloadCount: selected.downloadCount,
            }}
            onDownload={() => download(selected)}
          />
        )}

        {selected && (
          <div className='flex justify-center'>
            <a
              href={`${selected.fileUrl}`}
              target='_blank'
              rel='noopener noreferrer'
              className='inline-flex items-center gap-1.5 text-sm text-muted-foreground underline decoration-dashed underline-offset-4 hover:text-foreground'
            >
              <ExternalLink className='size-4' /> Open “{selected.title}” in a
              new tab
            </a>
          </div>
        )}
      </main>
    </>
  )
}
