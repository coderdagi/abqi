import QRCode from 'qrcode'

/** Render `text` as a QR code PNG data URL, styled to match the brand palette. */
export function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    margin: 1,
    width: 480,
    color: {
      dark: '#14130F',
      light: '#FDFBF6',
    },
  })
}
