import { useEffect, useState } from 'react'
import { Copy, Download, QrCode as QrCodeIcon } from 'lucide-react'
import { toast } from 'sonner'
import { qrDataUrl } from '@/lib/qr'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

interface QrCardProps {
  title: string
  description: string
  url: string
  fileName: string
}

/** A QR code card: generates the code client-side and offers download/copy. */
export function QrCard({ title, description, url, fileName }: QrCardProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    qrDataUrl(url).then((d) => {
      if (!cancelled) setDataUrl(d)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  function download() {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = fileName
    a.click()
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copied.')
    } catch {
      toast.error('Could not copy the link.')
    }
  }

  return (
    <Card className='overflow-hidden'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2 text-base'>
          <QrCodeIcon className='size-4 text-brand' /> {title}
        </CardTitle>
        <p className='text-sm text-muted-foreground'>{description}</p>
      </CardHeader>
      <CardContent className='flex flex-col items-center gap-4 sm:flex-row sm:items-start'>
        <div className='grid size-40 shrink-0 place-items-center overflow-hidden rounded-2xl border border-border bg-card shadow-soft'>
          {dataUrl ? (
            <img src={dataUrl} alt={`QR code for ${title}`} className='size-full' />
          ) : (
            <Skeleton className='size-full' />
          )}
        </div>
        <div className='flex w-full flex-col gap-2 sm:max-w-xs'>
          <p className='truncate rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground'>
            {url}
          </p>
          <div className='flex gap-2'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='flex-1'
              onClick={copyLink}
            >
              <Copy className='size-3.5' /> Copy link
            </Button>
            <Button
              type='button'
              variant='brand'
              size='sm'
              className='flex-1'
              onClick={download}
              disabled={!dataUrl}
            >
              <Download className='size-3.5' /> Download
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
