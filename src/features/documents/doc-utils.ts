export const IMAGE_KINDS = ['png', 'jpg', 'jpeg', 'webp', 'gif']

export function formatSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`
  return `${bytes} B`
}

export function getKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    pdf: 'PDF',
    png: 'Image',
    jpg: 'Image',
    jpeg: 'Image',
    webp: 'Image',
    gif: 'Image',
    doc: 'Word',
    docx: 'Word',
    ppt: 'PowerPoint',
    pptx: 'PowerPoint',
    xls: 'Excel',
    xlsx: 'Excel',
    txt: 'Text',
    zip: 'Archive',
    other: 'File',
  }
  return labels[kind.toLowerCase()] ?? 'Document'
}

export function isPdfKind(kind: string, mimeType?: string): boolean {
  return (
    kind.toLowerCase() === 'pdf' ||
    (mimeType ?? '').toLowerCase().startsWith('application/pdf')
  )
}

export function isImageKind(kind: string, mimeType?: string): boolean {
  return (
    IMAGE_KINDS.includes(kind.toLowerCase()) ||
    (mimeType ?? '').toLowerCase().startsWith('image/')
  )
}

export function isTextKind(kind: string, mimeType?: string): boolean {
  const mime = (mimeType ?? '').toLowerCase()
  return (
    kind.toLowerCase() === 'txt' ||
    (mime.startsWith('text/') && !mime.startsWith('text/html'))
  )
}

export type PreviewMode = 'pdf' | 'image' | 'text' | 'none'

export function previewMode(kind: string, mimeType?: string): PreviewMode {
  if (isPdfKind(kind, mimeType)) return 'pdf'
  if (isImageKind(kind, mimeType)) return 'image'
  if (isTextKind(kind, mimeType)) return 'text'
  return 'none'
}

export function canPreview(kind: string, mimeType?: string): boolean {
  return previewMode(kind, mimeType) !== 'none'
}

export function formatDocDate(iso: string | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Ask the API for the file as a real attachment (Content-Disposition). */
export function triggerDownload(doc: { fileUrl: string; title: string }) {
  const a = document.createElement('a')
  a.href = `${doc.fileUrl}?download=1`
  a.download = doc.title
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
