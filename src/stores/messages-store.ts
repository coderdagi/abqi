import { create } from 'zustand'
import { fetchUnreadMessageCount, subscribeToMyMessages } from '@/lib/messages'

interface MessagesState {
  unreadCount: number
  load: () => Promise<void>
  /** Start the realtime unread watcher once (idempotent). */
  watch: () => void
}

let watching = false

/**
 * Unread message count for nav badges. Real rows only: counted from
 * public.messages (RLS-scoped), refreshed on realtime changes.
 */
export const useMessagesStore = create<MessagesState>()((set, get) => ({
  unreadCount: 0,
  load: async () => {
    const count = await fetchUnreadMessageCount()
    set({ unreadCount: count })
  },
  watch: () => {
    if (watching) return
    watching = true
    void get().load()
    subscribeToMyMessages(() => {
      void get().load()
    })
  },
}))
