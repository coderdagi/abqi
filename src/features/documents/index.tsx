import { useEffect, useMemo, useState } from 'react'
import {
  Download,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Presentation,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'
import { DEMO_MODE } from '@/lib/runtime-config'
import { documents as seedDocuments, type Document } from '@/lib/db'
import { isAdminRole } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageHero } from '@/components/dashboard/page-hero'
import {
  formatDocDate,
  formatSize,
  getKindLabel,
  isImageKind,
  triggerDownload,
} from './doc-utils'
import { DocumentViewer, type PreviewDocument } from './document-viewer'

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

function DocumentIcon({ kind }: { kind: string }) {
  const normalized = kind.toLowerCase()
  const Comp = isImageKind(normalized)
    ? ImageIcon
    : (ICONS[normalized] ?? FileText)
  return <Comp className='size-5 text-muted-foreground' />
}

const KIND_FILTERS = [
  { value: 'all', label: 'All types' },
  { value: 'pdf', label: 'PDF' },
  { value: 'image', label: 'Images' },
  { value: 'word', label: 'Word' },
  { value: 'powerpoint', label: 'PowerPoint' },
  { value: 'excel', label: 'Excel' },
  { value: 'txt', label: 'Text' },
  { value: 'archive', label: 'Archive' },
]

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'downloads', label: 'Most downloaded' },
  { value: 'title', label: 'Title A–Z' },
  { value: 'largest', label: 'Largest first' },
]

const DEFAULT_CATEGORIES = [
  'Mathematics',
  'English',
  'Physics',
  'Chemistry',
  'Biology',
  'Psychology',
  'Guitar',
  'Music theory',
  'General',
]

const MAX_BYTES = 15 * 1024 * 1024

function categoryOf(doc: Document): string {
  return (doc.category ?? doc.subject ?? '').trim() || 'General'
}

function kindGroup(kind: string): string {
  const k = kind.toLowerCase()
  if (isImageKind(k)) return 'image'
  if (k === 'doc' || k === 'docx') return 'word'
  if (k === 'ppt' || k === 'pptx') return 'powerpoint'
  if (k === 'xls' || k === 'xlsx') return 'excel'
  if (k === 'zip') return 'archive'
  return k
}

function filterClient(
  docs: Document[],
  query: string,
  category: string,
  kind: string,
  sort: string
): Document[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const filtered = docs.filter((doc) => {
    const cat = categoryOf(doc)
    if (category !== 'All') {
      if (category === 'General') {
        if (cat !== 'General') return false
      } else if (cat.toLowerCase() !== category.toLowerCase()) {
        return false
      }
    }
    if (kind !== 'all' && kindGroup(doc.kind) !== kind) return false
    if (tokens.length) {
      const haystack = [
        doc.title,
        cat,
        doc.kind,
        getKindLabel(doc.kind),
        doc.uploadedByName ?? '',
        doc.uploadedBy,
      ]
        .join(' ')
        .toLowerCase()
      if (!tokens.every((token) => haystack.includes(token))) return false
    }
    return true
  })

  return [...filtered].sort((a, b) => {
    if (sort === 'oldest') {
      return a.uploadedAt.localeCompare(b.uploadedAt)
    }
    if (sort === 'downloads') {
      return (
        b.downloadCount - a.downloadCount ||
        b.uploadedAt.localeCompare(a.uploadedAt)
      )
    }
    if (sort === 'title') return a.title.localeCompare(b.title)
    if (sort === 'largest') {
      return (
        b.sizeBytes - a.sizeBytes || b.uploadedAt.localeCompare(a.uploadedAt)
      )
    }
    return b.uploadedAt.localeCompare(a.uploadedAt)
  })
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

type Facet = { name: string; count: number }

export function DocumentsPage() {
  const role = useAuthStore((s) => s.auth.user?.role[0])
  const canManage = role === 'teacher' || (role ? isAdminRole(role) : false)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [kind, setKind] = useState('all')
  const [sort, setSort] = useState('newest')
  const [tick, setTick] = useState(0)

  const [liveDocs, setLiveDocs] = useState<Document[] | null>(null)
  const [facets, setFacets] = useState<Facet[] | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)

  const [previewDoc, setPreviewDoc] = useState<Document | null>(null)

  const [showUpload, setShowUpload] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [title, setTitle] = useState('')
  const [uploadCategory, setUploadCategory] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const [editing, setEditing] = useState<Document | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Debounce the search box so typing feels instant but hits the API once.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  // Search engine request: server applies q / category / kind / sort.
  const requestKey = `${debouncedQuery}|${category}|${kind}|${sort}|${tick}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams()
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim())
    if (category !== 'All') params.set('category', category)
    if (kind !== 'all') params.set('kind', kind)
    if (sort !== 'newest') params.set('sort', sort)
    const qs = params.toString()
    apiGet<Document[]>(`/documents${qs ? `?${qs}` : ''}`)
      .then((rows) => {
        if (cancelled) return
        setLiveDocs(rows)
        setOffline(false)
        setLoadedKey(requestKey)
      })
      .catch(() => {
        if (!cancelled) {
          setLiveDocs(null)
          setOffline(true)
          setLoadedKey(requestKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [debouncedQuery, category, kind, sort, tick, requestKey])

  // Category facets with counts.
  useEffect(() => {
    let cancelled = false
    apiGet<Facet[]>('/documents/categories')
      .then((rows) => {
        if (!cancelled) setFacets(rows)
      })
      .catch(() => {
        if (!cancelled) setFacets(null)
      })
    return () => {
      cancelled = true
    }
  }, [tick])

  const docs = useMemo(() => {
    if (liveDocs) return liveDocs
    // Seed documents are demo data: only in explicit demo mode, never as a
    // silent production fallback.
    if (!DEMO_MODE) return []
    return filterClient(seedDocuments, debouncedQuery, category, kind, sort)
  }, [liveDocs, debouncedQuery, category, kind, sort])

  const computedFacets = useMemo<Facet[]>(() => {
    if (!DEMO_MODE) return []
    const counts = new Map<string, number>()
    for (const doc of seedDocuments) {
      const cat = categoryOf(doc)
      counts.set(cat, (counts.get(cat) ?? 0) + 1)
    }
    return Array.from(counts, ([name, count]) => ({ name, count })).sort(
      (a, b) => a.name.localeCompare(b.name)
    )
  }, [])

  const activeFacets = facets ?? computedFacets
  const total = activeFacets.reduce((sum, facet) => sum + facet.count, 0)
  const categorySuggestions = useMemo(() => {
    return Array.from(
      new Set([...activeFacets.map((f) => f.name), ...DEFAULT_CATEGORIES])
    )
  }, [activeFacets])

  const hasActiveFilters =
    query.trim() !== '' ||
    category !== 'All' ||
    kind !== 'all' ||
    sort !== 'newest'

  function clearFilters() {
    setQuery('')
    setDebouncedQuery('')
    setCategory('All')
    setKind('all')
    setSort('newest')
  }

  function refresh() {
    setTick((t) => t + 1)
  }

  function download(doc: Document) {
    triggerDownload(doc)
    toast.success(`Downloading "${doc.title}"`)
    window.setTimeout(refresh, 600)
  }

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault()
    if (!file) {
      toast.error('Choose a PDF, image or document file first')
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
        category: uploadCategory.trim() || 'General',
        fileName: file.name,
        mimeType: file.type || undefined,
        dataBase64: toBase64(buffer),
      })
      toast.success(`Uploaded "${created.title}" to ${categoryOf(created)}`)
      setTitle('')
      setUploadCategory('')
      setFile(null)
      setShowUpload(false)
      refresh()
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
      if (previewDoc?.id === doc.id) setPreviewDoc(null)
      refresh()
    } catch {
      toast.error('Could not delete the document')
    }
  }

  function openEdit(doc: Document) {
    setEditing(doc)
    setEditTitle(doc.title)
    setEditCategory(categoryOf(doc))
  }

  async function handleEditSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!editing) return
    if (!editTitle.trim()) {
      toast.error('Title is required')
      return
    }
    setSavingEdit(true)
    try {
      const updated = await apiPatch<Document>(`/documents/${editing.id}`, {
        title: editTitle.trim(),
        category: editCategory.trim() || 'General',
      })
      toast.success('Document updated')
      if (previewDoc?.id === editing.id) setPreviewDoc(updated)
      setEditing(null)
      refresh()
    } catch {
      toast.error('Could not update the document')
    } finally {
      setSavingEdit(false)
    }
  }

  const previewDocument: PreviewDocument | null = previewDoc
    ? {
        id: previewDoc.id,
        title: previewDoc.title,
        kind: previewDoc.kind,
        fileUrl: previewDoc.fileUrl,
        sizeBytes: previewDoc.sizeBytes,
        mimeType: previewDoc.mimeType,
        downloadCount: previewDoc.downloadCount,
        category: categoryOf(previewDoc),
        uploadedByName: previewDoc.uploadedByName,
        uploadedAt: previewDoc.uploadedAt,
      }
    : null

  return (
    <>
      <PageHero art='learning'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              Documents
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Class materials &amp; documents
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Search by keyword, filter by category and preview real PDFs,
              images and notes right in the browser.
            </p>
          </div>
          <div className='flex items-center gap-3'>
            <span className='text-sm text-muted-foreground'>
              {total} document{total !== 1 ? 's' : ''}
            </span>
            {canManage && (
              <Button size='sm' onClick={() => setShowUpload((v) => !v)}>
                <Upload className='me-1.5 size-4' />
                {showUpload ? 'Close' : 'Upload'}
              </Button>
            )}
          </div>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <div className='space-y-3 rounded-2xl border bg-card p-3 sm:p-4'>
          <div className='flex flex-col gap-2 lg:flex-row'>
            <div className='relative flex-1'>
              <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder='Search documents by title, category, type or uploader…'
                className='ps-9'
                aria-label='Search documents'
              />
              {query && (
                <button
                  type='button'
                  aria-label='Clear search'
                  onClick={() => setQuery('')}
                  className='absolute end-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground'
                >
                  <X className='size-4' />
                </button>
              )}
            </div>
            <div className='flex flex-wrap gap-2 sm:flex-nowrap'>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger
                  className='min-w-[140px] flex-1 sm:w-[150px] sm:flex-none'
                  aria-label='Filter by file type'
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KIND_FILTERS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger
                  className='min-w-[160px] flex-1 sm:w-[170px] sm:flex-none'
                  aria-label='Sort documents'
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className='-mx-1 flex gap-2 overflow-x-auto px-1 pb-1'>
            <button
              type='button'
              aria-pressed={category === 'All'}
              onClick={() => setCategory('All')}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                category === 'All'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
              )}
            >
              All categories
              <span className='rounded-full bg-black/10 px-1.5 text-[10px] dark:bg-white/15'>
                {total}
              </span>
            </button>
            {activeFacets.map((facet) => (
              <button
                key={facet.name}
                type='button'
                aria-pressed={category === facet.name}
                onClick={() => setCategory(facet.name)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  category === facet.name
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
              >
                {facet.name}
                <span className='rounded-full bg-black/10 px-1.5 text-[10px] dark:bg-white/15'>
                  {facet.count}
                </span>
              </button>
            ))}
          </div>

          <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
            <span className='inline-flex items-center gap-1.5'>
              Showing {docs.length} of {total} document
              {total !== 1 ? 's' : ''}
              {loading && <Loader2 className='size-3.5 animate-spin' />}
              {offline &&
                (DEMO_MODE
                  ? ' · demo data (API offline)'
                  : ' · documents service unavailable')}
            </span>
            {hasActiveFilters && (
              <Button
                type='button'
                size='sm'
                variant='ghost'
                className='h-7 px-2 text-xs'
                onClick={clearFilters}
              >
                <X className='me-1 size-3.5' />
                Clear filters
              </Button>
            )}
          </div>
        </div>

        <datalist id='doc-category-options'>
          {categorySuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        {canManage && showUpload && (
          <form
            onSubmit={handleUpload}
            className='space-y-4 rounded-2xl border bg-card p-4 sm:p-5'
          >
            <div>
              <h2 className='font-semibold'>Upload a document</h2>
              <p className='text-sm text-muted-foreground'>
                PDF, image, Word, PowerPoint, Excel, text or zip — up to 15 MB.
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
                <span className='font-medium'>Category</span>
                <Input
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  placeholder='e.g. Mathematics (defaults to General)'
                  list='doc-category-options'
                />
              </label>
            </div>
            <label className='block space-y-1.5 text-sm'>
              <span className='font-medium'>File</span>
              <Input
                type='file'
                accept='.pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,application/pdf,image/*'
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
                {uploading ? (
                  <Loader2 className='me-1.5 size-4 animate-spin' />
                ) : (
                  <Upload className='me-1.5 size-4' />
                )}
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
          {docs.length === 0 ? (
            <div className='col-span-full rounded-2xl border bg-card p-12 text-center sm:p-16'>
              <div className='mx-auto grid size-12 place-items-center rounded-2xl bg-muted'>
                <Search className='size-5 text-muted-foreground' />
              </div>
              <p className='mt-3 font-medium'>No documents found</p>
              <p className='mt-1 text-sm text-muted-foreground'>
                {hasActiveFilters
                  ? 'Try another keyword or clear the filters.'
                  : canManage
                    ? 'Upload the first document for your class.'
                    : 'No documents have been shared yet.'}
              </p>
              {hasActiveFilters && (
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='mt-4'
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            docs.map((doc) => (
              <article
                key={doc.id}
                className='flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50'
                onClick={() => setPreviewDoc(doc)}
              >
                <div className='flex items-start gap-3'>
                  <div className='grid size-10 shrink-0 place-items-center rounded-xl bg-muted/50'>
                    <DocumentIcon kind={doc.kind} />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <h2 className='line-clamp-2 font-semibold'>{doc.title}</h2>
                    <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                      {doc.uploadedByName ?? 'Abqi teacher'} ·{' '}
                      {formatDocDate(doc.uploadedAt)} ·{' '}
                      {formatSize(doc.sizeBytes)}
                    </p>
                  </div>
                </div>

                <div className='flex flex-wrap items-center gap-1.5'>
                  <Badge variant='secondary'>{categoryOf(doc)}</Badge>
                  <Badge variant='outline'>{getKindLabel(doc.kind)}</Badge>
                </div>

                <div className='mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm text-muted-foreground'>
                  <span className='text-xs'>{doc.downloadCount} downloads</span>
                  <div className='flex flex-wrap items-center justify-end gap-1'>
                    {canManage && (
                      <>
                        <Button
                          size='sm'
                          variant='ghost'
                          aria-label={`Edit ${doc.title}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            openEdit(doc)
                          }}
                        >
                          <Pencil className='size-4' />
                        </Button>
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
                      </>
                    )}
                    <Button
                      size='sm'
                      variant='ghost'
                      onClick={(e) => {
                        e.stopPropagation()
                        setPreviewDoc(doc)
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
                      <Download className='me-1 size-3.5' />
                      Save
                    </Button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </main>

      <DocumentViewer
        key={previewDoc?.id ?? 'none'}
        document={previewDocument}
        open={Boolean(previewDocument)}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null)
        }}
        onDownload={() => {
          if (previewDoc) download(previewDoc)
        }}
      />

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>Edit document</DialogTitle>
            <DialogDescription>
              Rename the document or move it to another category.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className='space-y-4'>
            <label className='block space-y-1.5 text-sm'>
              <span className='font-medium'>Title</span>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder='Document title'
              />
            </label>
            <label className='block space-y-1.5 text-sm'>
              <span className='font-medium'>Category</span>
              <Input
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder='e.g. Mathematics'
                list='doc-category-options'
              />
            </label>
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type='submit' disabled={savingEdit}>
                {savingEdit && (
                  <Loader2 className='me-1.5 size-4 animate-spin' />
                )}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
