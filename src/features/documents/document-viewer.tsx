import { useEffect, useRef, useState } from 'react'
import {
  Download,
  ExternalLink,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  formatSize,
  getKindLabel,
  isImageKind,
  previewMode,
  triggerDownload,
} from './doc-utils'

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

function DocumentIcon({
  kind,
  className,
}: {
  kind: string
  className?: string
}) {
  const normalized = kind.toLowerCase()
  const Comp = isImageKind(normalized)
    ? ImageIcon
    : (ICONS[normalized] ?? FileText)
  return <Comp className={className ?? 'size-4 text-muted-foreground'} />
}

export type PreviewDocument = {
  id: string
  title: string
  kind: string
  fileUrl: string
  sizeBytes: number
  mimeType: string
  downloadCount: number
  category?: string
  subject?: string
  uploadedByName?: string
  uploadedAt?: string
}

type DocumentViewerProps = {
  document: PreviewDocument | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDownload?: (doc: PreviewDocument) => void
}

/**
 * Full-screen-ish document preview dialog with a modern toolbar:
 * PDF (native embedded viewer with zoom), images (zoomable), plain text
 * (fetched and rendered), plus open-in-new-tab, copy link, fullscreen and
 * real file download. Falls back to a download card for non-previewable types.
 */
export function DocumentViewer({
  document,
  open,
  onOpenChange,
  onDownload,
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(1)
  const [textState, setTextState] = useState<{
    id: string
    text: string
    error: boolean
  } | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const docId = document?.id
  const mode = document ? previewMode(document.kind, document.mimeType) : 'none'
  const currentText = textState && textState.id === docId ? textState : null
  const text = currentText?.text ?? ''
  const textError = Boolean(currentText?.error)
  const textLoading = mode === 'text' && !currentText

  useEffect(() => {
    if (!open || !document || mode !== 'text') return
    const id = document.id
    const url = document.fileUrl
    let cancelled = false
    fetch(url, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load text file')
        return res.text()
      })
      .then((content) => {
        if (!cancelled) setTextState({ id, text: content, error: false })
      })
      .catch(() => {
        if (!cancelled) setTextState({ id, text: '', error: true })
      })
    return () => {
      cancelled = true
    }
  }, [open, document, mode])

  useEffect(() => {
    function onChange() {
      setFullscreen(Boolean(window.document.fullscreenElement))
    }
    window.document.addEventListener('fullscreenchange', onChange)
    return () =>
      window.document.removeEventListener('fullscreenchange', onChange)
  }, [])

  function handleDownload() {
    if (!document) return
    if (onDownload) {
      onDownload(document)
      return
    }
    triggerDownload(document)
    toast.success(`Downloading "${document.title}"`)
  }

  async function copyLink() {
    if (!document) return
    const url = `${window.location.origin}${document.fileUrl}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Preview link copied')
    } catch {
      toast.error('Could not copy the link')
    }
  }

  async function toggleFullscreen() {
    const el = containerRef.current
    if (!el) return
    try {
      if (window.document.fullscreenElement) {
        await window.document.exitFullscreen()
      } else {
        await el.requestFullscreen()
      }
    } catch {
      toast.error('Fullscreen is not available in this browser')
    }
  }

  function changeZoom(delta: number) {
    setZoom((z) =>
      Math.min(2, Math.max(0.5, Math.round((z + delta) * 10) / 10))
    )
  }

  const zoomPercent = Math.round(zoom * 100)
  const pdfSrc = document
    ? zoom === 1
      ? `${document.fileUrl}#view=FitH&toolbar=1&navpanes=0`
      : `${document.fileUrl}#zoom=${zoomPercent}&toolbar=1&navpanes=0`
    : ''

  return (
    <Dialog open={open && Boolean(document)} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className='flex h-[92svh] w-[calc(100vw-1rem)] max-w-6xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:h-[88svh] sm:w-[calc(100vw-3rem)]'
      >
        {document && (
          <>
            <div className='flex items-start justify-between gap-3 border-b border-border px-3 py-3 sm:px-5'>
              <div className='flex min-w-0 items-center gap-3'>
                <div className='grid size-10 shrink-0 place-items-center rounded-xl bg-muted/60'>
                  <DocumentIcon kind={document.kind} />
                </div>
                <div className='min-w-0'>
                  <DialogTitle className='truncate text-base font-semibold'>
                    {document.title}
                  </DialogTitle>
                  <DialogDescription className='truncate text-xs text-muted-foreground'>
                    {getKindLabel(document.kind)}
                    {' · '}
                    {formatSize(document.sizeBytes)}
                    {' · '}
                    {document.downloadCount} downloads
                    {document.category || document.subject
                      ? ` · ${document.category ?? document.subject}`
                      : ''}
                  </DialogDescription>
                </div>
              </div>
              <Button
                type='button'
                size='icon'
                variant='ghost'
                className='shrink-0'
                aria-label='Close preview'
                onClick={() => onOpenChange(false)}
              >
                <X className='size-4' />
              </Button>
            </div>

            <div className='flex flex-wrap items-center gap-1.5 border-b border-border bg-muted/30 px-3 py-2 sm:px-5'>
              {mode !== 'none' && (
                <div className='me-1 flex items-center gap-1 rounded-lg border border-border bg-background p-0.5'>
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='size-7'
                    aria-label='Zoom out'
                    disabled={zoom <= 0.5}
                    onClick={() => changeZoom(-0.1)}
                  >
                    <ZoomOut className='size-3.5' />
                  </Button>
                  <span className='min-w-11 text-center text-xs font-medium tabular-nums'>
                    {zoomPercent}%
                  </span>
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='size-7'
                    aria-label='Zoom in'
                    disabled={zoom >= 2}
                    onClick={() => changeZoom(0.1)}
                  >
                    <ZoomIn className='size-3.5' />
                  </Button>
                </div>
              )}
              <Button
                type='button'
                size='sm'
                variant='ghost'
                onClick={() => void copyLink()}
              >
                <Link2 className='me-1.5 size-3.5' />
                Copy link
              </Button>
              <Button type='button' size='sm' variant='ghost' asChild>
                <a
                  href={document.fileUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <ExternalLink className='me-1.5 size-3.5' />
                  New tab
                </a>
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                onClick={() => void toggleFullscreen()}
              >
                {fullscreen ? (
                  <Minimize2 className='me-1.5 size-3.5' />
                ) : (
                  <Maximize2 className='me-1.5 size-3.5' />
                )}
                {fullscreen ? 'Exit full' : 'Fullscreen'}
              </Button>
              <Button
                type='button'
                size='sm'
                className='ms-auto'
                onClick={handleDownload}
              >
                <Download className='me-1.5 size-3.5' />
                Download
              </Button>
            </div>

            <div
              ref={containerRef}
              className='relative flex-1 overflow-auto bg-muted/20 p-2 sm:p-4'
            >
              {mode === 'pdf' && (
                <iframe
                  key={`${document.id}-${zoomPercent}`}
                  src={pdfSrc}
                  title={document.title}
                  className='h-full min-h-[420px] w-full rounded-xl border border-border bg-background'
                />
              )}

              {mode === 'image' && (
                <div className='flex min-h-full items-start justify-center'>
                  <img
                    src={document.fileUrl}
                    alt={document.title}
                    className='max-w-full rounded-xl border border-border bg-background shadow-sm transition-transform'
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top center',
                    }}
                  />
                </div>
              )}

              {mode === 'text' && (
                <div className='mx-auto min-h-full max-w-3xl rounded-xl border border-border bg-background p-4 shadow-sm sm:p-6'>
                  {textLoading ? (
                    <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                      <Loader2 className='size-4 animate-spin' />
                      Loading text preview…
                    </div>
                  ) : textError ? (
                    <div className='space-y-3 text-sm text-muted-foreground'>
                      <p>Could not load the text preview.</p>
                      <Button size='sm' variant='outline' asChild>
                        <a
                          href={document.fileUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                        >
                          <ExternalLink className='me-1.5 size-3.5' />
                          Open in a new tab
                        </a>
                      </Button>
                    </div>
                  ) : (
                    <pre
                      className='font-sans leading-7 whitespace-pre-wrap text-foreground'
                      style={{ fontSize: `${0.875 * zoom}rem` }}
                    >
                      {text || 'This text file is empty.'}
                    </pre>
                  )}
                </div>
              )}

              {mode === 'none' && (
                <div className='flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-background px-4 py-10 text-center'>
                  <div
                    className={cn(
                      'grid size-16 place-items-center rounded-2xl bg-muted/60'
                    )}
                  >
                    <DocumentIcon
                      kind={document.kind}
                      className='size-8 text-muted-foreground'
                    />
                  </div>
                  <div>
                    <p className='font-semibold'>
                      Preview is not available for {getKindLabel(document.kind)}{' '}
                      files
                    </p>
                    <p className='mt-1 text-sm text-muted-foreground'>
                      Download the file to open it with the right app on your
                      device.
                    </p>
                  </div>
                  <Button type='button' onClick={handleDownload}>
                    <Download className='me-1.5 size-4' />
                    Download {getKindLabel(document.kind)}
                  </Button>
                </div>
              )}
            </div>

            <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-3 py-2 text-[11px] text-muted-foreground sm:px-5'>
              <span className='truncate'>
                {document.uploadedByName
                  ? `Uploaded by ${document.uploadedByName}`
                  : 'Abqi class material'}
                {document.uploadedAt
                  ? ` · ${new Date(document.uploadedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
                  : ''}
              </span>
              <span className='truncate'>
                {mode === 'pdf'
                  ? 'Embedded PDF viewer'
                  : mode === 'image'
                    ? 'Image preview'
                    : mode === 'text'
                      ? 'Plain text preview'
                      : 'Download required'}
              </span>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
