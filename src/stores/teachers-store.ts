import { create } from 'zustand'
import { fetchTeachers, type Teacher } from '@/lib/teachers'

/**
 * Shared cache for the real teacher directory (Supabase `teachers` table).
 * Both the public "Find teachers" page and the needs-board matching logic
 * read from here so the directory is only fetched once per session.
 */
interface TeachersState {
  teachers: Teacher[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  load: () => Promise<void>
}

export const useTeachersStore = create<TeachersState>((set, get) => ({
  teachers: [],
  status: 'idle',
  error: null,
  load: async () => {
    if (get().status === 'loading' || get().status === 'ready') return
    set({ status: 'loading', error: null })
    const { teachers, error } = await fetchTeachers()
    set({ teachers, status: error ? 'error' : 'ready', error })
  },
}))
