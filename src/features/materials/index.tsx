import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  BookOpen,
  Download,
  Eye,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Info,
  Presentation,
  Search,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { documents as seedDocuments, type Document } from '@/lib/db'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PageHero } from '@/components/dashboard/page-hero'
import {
  formatDocDate,
  formatSize,
  getKindLabel,
  isImageKind,
  triggerDownload,
} from '@/features/documents/doc-utils'
import {
  DocumentViewer,
  type PreviewDocument,
} from '@/features/documents/document-viewer'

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

function MaterialIcon({ kind }: { kind: string }) {
  const normalized = kind.toLowerCase()
  const Comp = isImageKind(normalized)
    ? ImageIcon
    : (ICONS[normalized] ?? FileText)
  return <Comp className='size-5 text-muted-foreground' />
}

function categoryOf(doc: Document): string {
  return (doc.category ?? doc.subject ?? '').trim() || 'General'
}

export function MaterialsPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [tick, setTick] = useState(0)
  const [previewDoc, setPreviewDoc] = useState<Document | null>(null)

  const { data: docs, status: liveStatus, retry: retryLive } =
    useLiveState<Document[]>(`/documents?r=${tick}`, seedDocuments)

  const facets = useMemo(() => {
    const counts = new Map<string, number>()
    for (const doc of docs) {
      const cat = categoryOf(doc)
      counts.set(cat, (counts.get(cat) ?? 0) + 1)
    }
    return Array.from(counts, ([name, count]) => ({ name, count })).sort(
      (a, b) => a.name.localeCompare(b.name)
    )
  }, [docs])

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return [...docs]
      .filter((doc) => {
        const cat = categoryOf(doc)
        if (
          category !== 'All' &&
          cat.toLowerCase() !== category.toLowerCase()
        ) {
          return false
        }
        if (tokens.length) {
          const haystack = [
            doc.title,
            cat,
            doc.kind,
            getKindLabel(doc.kind),
            doc.uploadedByName ?? '',
          ]
            .join(' ')
            .toLowerCase()
          if (!tokens.every((token) => haystack.includes(token))) return false
        }
        return true
      })
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
  }, [docs, query, category])

  const hasFilters = query.trim() !== '' || category !== 'All'

  function clearFilters() {
    setQuery('')
    setCategory('All')
  }

  function download(doc: Document) {
    triggerDownload(doc)
    toast.success(`Downloading "${doc.title}"`)
    window.setTimeout(() => setTick((t) => t + 1), 600)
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
              Materials
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Modules &amp; worksheets
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Real class documents from Abqi teachers — preview PDFs, images and
              notes instantly, then download for offline study.
            </p>
          </div>
          <Button size='sm' variant='outline' asChild>
            <Link to='/documents'>
              Open document library
              <ArrowRight className='ms-1.5 size-4' />
            </Link>
          </Button>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <div className='space-y-3 rounded-2xl border bg-card p-3 sm:p-4'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search materials by title, category, type or teacher…'
              className='ps-9'
              aria-label='Search materials'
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
              All subjects
              <span className='rounded-full bg-black/10 px-1.5 text-[10px] dark:bg-white/15'>
                {docs.length}
              </span>
            </button>
            {facets.map((facet) => (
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
            <span>
              Showing {filtered.length} of {docs.length} material
              {docs.length !== 1 ? 's' : ''}
            </span>
            {hasFilters && (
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

        {filtered.length === 0 ? (
          <div className='rounded-2xl border bg-card p-12 text-center sm:p-16'>
            <div className='mx-auto grid size-12 place-items-center rounded-2xl bg-muted'>
              <BookOpen className='size-5 text-muted-foreground' />
            </div>
            <p className='mt-3 font-medium'>No materials found</p>
            <p className='mt-1 text-sm text-muted-foreground'>
              {hasFilters
                ? 'Try a different keyword or subject filter.'
                : 'Teachers have not uploaded materials yet.'}
            </p>
            {hasFilters && (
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
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {filtered.map((material) => (
              <article
                key={material.id}
                className='flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50'
                onClick={() => setPreviewDoc(material)}
              >
                <div className='flex items-start gap-3'>
                  <div className='grid size-10 shrink-0 place-items-center rounded-xl bg-muted/50'>
                    <MaterialIcon kind={material.kind} />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <h2 className='line-clamp-2 font-semibold'>
                      {material.title}
                    </h2>
                    <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                      {material.uploadedByName ?? 'Abqi teacher'} · uploaded{' '}
                      {formatDocDate(material.uploadedAt)}
                    </p>
                  </div>
                </div>

                <div className='flex flex-wrap items-center gap-1.5'>
                  <Badge variant='secondary'>{categoryOf(material)}</Badge>
                  <Badge variant='outline'>{getKindLabel(material.kind)}</Badge>
                  <span className='ms-auto text-xs text-muted-foreground'>
                    {formatSize(material.sizeBytes)} · {material.downloadCount}{' '}
                    downloads
                  </span>
                </div>

                <div className='mt-auto flex flex-wrap gap-2 border-t pt-3'>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={(e) => {
                      e.stopPropagation()
                      setPreviewDoc(material)
                    }}
                  >
                    <Eye className='me-1.5 size-4' />
                    Preview
                  </Button>
                  <Button
                    size='sm'
                    onClick={(e) => {
                      e.stopPropagation()
                      download(material)
                    }}
                  >
                    <Download className='me-1.5 size-4' />
                    Download
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <Card className='border-teal/20 bg-teal/5'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Info className='size-5 text-teal' /> The 15-day rule
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className='text-sm leading-6 text-muted-foreground'>
              Teachers must upload new material every 15 days — worksheets,
              modules or practice sheets — so your child always has something
              fresh to work on between lessons.
            </p>
          </CardContent>
        </Card>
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
    </>
  )
}
