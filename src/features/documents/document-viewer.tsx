import {
  Download,
  FileText,
  File,
  Presentation,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const ICONS: Record<string, React.ElementType> = {
  pdf: FileText,
  doc: File,
  docx: File,
  ppt: Presentation,
  pptx: Presentation,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  default: FileText,
}

function DocumentIcon({
  kind,
  className,
}: {
  kind: string
  className?: string
}) {
  const Comp = ICONS[kind] ?? ICONS.default
  return <Comp className={className ?? 'size-4 text-muted-foreground'} />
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

function formatSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`
  return `${bytes} B`
}

type DocumentViewerProps = {
  document: {
    id: string
    title: string
    kind: string
    fileUrl: string
    sizeBytes: number
    mimeType: string
    downloadCount: number
  }
  onDownload?: () => void
  className?: string
}

export function DocumentViewer({
  document,
  onDownload,
  className,
}: DocumentViewerProps) {
  const isPdf = document.kind === 'pdf'

  function handleDownload() {
    if (onDownload) {
      onDownload()
      return
    }
    // Fallback: ask the API for the file as a real attachment.
    const a = window.document.createElement('a')
    a.href = `${document.fileUrl}?download=1`
    a.download = document.title
    a.rel = 'noopener'
    window.document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const previewable = isPdf || document.kind === 'txt'

  return (
    <section className={className}>
      <Card className='overflow-hidden'>
        <CardHeader className='flex flex-row items-center justify-between gap-2 p-4 sm:p-5'>
          <div className='flex items-center gap-3'>
            <div
              className={`grid size-10 shrink-0 place-items-center rounded-xl bg-muted/50 text-muted-foreground`}
            >
              <DocumentIcon kind={document.kind} />
            </div>
            <div>
              <CardTitle className='text-base leading-none'>
                {document.title}
              </CardTitle>
              <p className='text-xs text-muted-foreground'>
                {getKindLabel(document.kind)} · {formatSize(document.sizeBytes)}{' '}
                · {document.downloadCount} downloads
              </p>
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            {previewable && (
              <Button size='sm' variant='ghost' asChild>
                <a
                  href={document.fileUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <ExternalLink className='me-1.5 size-4' /> Open
                </a>
              </Button>
            )}
            <Button size='sm' variant='outline' onClick={handleDownload}>
              <Download className='me-1.5 size-4' /> Download
            </Button>
          </div>
        </CardHeader>
        <CardContent className='p-0 sm:p-6'>
          {previewable ? (
            <div className='flex min-h-[400px] items-center justify-center rounded-2xl border border-border bg-background'>
              <iframe
                src={document.fileUrl}
                className='h-[60svh] min-h-[400px] w-full rounded-xl border-0 sm:h-[560px]'
                title={document.title}
              />
            </div>
          ) : (
            <div className='flex min-h-[400px] flex-col items-center justify-center gap-3 text-muted-foreground'>
              <DocumentIcon kind={document.kind} className='size-12' />
              <p>
                Preview not available for {getKindLabel(document.kind)} files.
              </p>
              <Button size='sm' onClick={handleDownload} variant='default'>
                <Download className='me-1.5 size-4' /> Download file
              </Button>
            </div>
          )}
        </CardContent>
        {!previewable && (
          <div className='border-t border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground'>
            Cannot preview {getKindLabel(document.kind)} in the browser. Use the
            Download button to open it locally.
          </div>
        )}
      </Card>
    </section>
  )
}
