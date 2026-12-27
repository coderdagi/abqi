import { toast } from 'sonner'

/**
 * Formerly a demo helper that toasted raw submitted form values — which
 * could include passwords. It must never display submitted data again.
 */
export function showSubmittedData(_data?: unknown, _title?: string) {
  toast.success('Saved')
}
