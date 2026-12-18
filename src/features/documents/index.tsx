import { useState } from 'react'
import {
  Search,
  FileText,
  File,
  Presentation,
  FileSpreadsheet,
  FileArchive,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  getDocuments,
  downloadDocument,
  type Document,
  type DocumentKind,
} from '@/lib/db'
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

export function DocumentsPage() {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Document | null>(null)
  const all = getDocuments()
  const list = query
    ? all.filter(
        (d) =>
          d.title.toLowerCase().includes(query.toLowerCase()) ||
          getKindLabel(d.kind).toLowerCase().includes(query.toLowerCase())
      )
    : all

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
              Open or download worksheets, presentations, notes and course
              files.
            </p>
          </div>
          <span className='text-sm text-muted-foreground'>
            {list.length} document{list.length !== 1 ? 's' : ''}
          </span>
        </div>
      </header>

      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='space-y-3 rounded-2xl border bg-card p-3 sm:p-4'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search documents…'
              className='ps-9'
              aria-label='Search documents'
            />
          </div>
        </div>

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {list.length === 0 ? (
            <div className='col-span-full rounded-2xl border bg-card p-16 text-center'>
              <p className='font-medium'>No documents found</p>
              <p className='mt-1 text-sm text-muted-foreground'>
                Try another search or upload new material.
              </p>
            </div>
          ) : (
            list.map((document) => (
              <article
                key={document.id}
                className='flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50'
                onClick={() => setSelected(document)}
              >
                <div className='flex items-center gap-3'>
                  <div className='grid size-10 shrink-0 place-items-center rounded-xl bg-muted/50'>
                    <DocumentIcon kind={document.kind} />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <h2 className='truncate font-semibold'>{document.title}</h2>
                    <p className='truncate text-xs text-muted-foreground'>
                      {getKindLabel(document.kind)} ·{' '}
                      {formatSize(document.sizeBytes)}
                    </p>
                  </div>
                  <Badge variant='secondary' className='text-xs'>
                    {getKindLabel(document.kind)}
                  </Badge>
                </div>
                <div className='mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm text-muted-foreground'>
                  <span>{document.downloadCount} downloads</span>
                  <div className='flex gap-1'>
                    <Button
                      size='sm'
                      variant='ghost'
                      onClick={() => setSelected(document)}
                    >
                      View
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={(e) => {
                        e.stopPropagation()
                        downloadDocument(document.id)
                        toast.success(
                          `Downloading "${document.title}" (preview)`
                        )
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
            onDownload={() => {
              toast.success(`Downloading "${selected.title}" (preview)`)
              setSelected(null)
            }}
          />
        )}

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
