import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { fetchTeachers, type Teacher } from '@/lib/teachers'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatusBadge } from './components'

export function AdminTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchTeachers().then((result) => {
      setTeachers(result.teachers)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: state already starts as 'loading', so the effect only
  // kicks off the fetch — it must not call setState synchronously.
  useEffect(() => {
    let cancelled = false
    fetchTeachers().then((result) => {
      if (cancelled) return
      setTeachers(result.teachers)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function toggleVerified(teacher: Teacher) {
    const next = !teacher.verified
    setUpdatingId(teacher.id)
    const { error: updateError } = await supabase
      .from('teachers')
      .update({ verified: next })
      .eq('id', teacher.id)
      .select('id, verified')
      .single()
    setUpdatingId(null)
    if (updateError) {
      toast.error(
        `Could not ${next ? 'verify' : 'unverify'} ${teacher.name}: ${updateError.message}`
      )
      return
    }
    setTeachers((current) =>
      current.map((row) =>
        row.id === teacher.id ? { ...row, verified: next } : row
      )
    )
    toast.success(`${teacher.name} ${next ? 'verified' : 'unverified'}`)
  }

  return (
    <>
      <AdminHeader
        title='Teachers'
        subtitle='Real rows from the public teacher directory.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          A teacher appears here after they list themselves in the directory.
          Verifying is a staff decision — check ID and credentials first.
          There is no applications or exam queue table yet.
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load teachers
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {status === 'loading' ? (
          <Skeleton className='h-48 w-full rounded-2xl' />
        ) : (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Subjects</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Verified</TableHead>
                  <TableHead className='text-end'>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No teachers yet. When a teacher lists themselves in the
                      directory, they will appear here.
                    </TableCell>
                  </TableRow>
                ) : (
                  teachers.map((teacher) => (
                    <TableRow key={teacher.id}>
                      <TableCell className='font-medium'>
                        {teacher.name}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {teacher.subjects.length > 0
                          ? teacher.subjects.join(', ')
                          : '—'}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {teacher.area || '—'}
                      </TableCell>
                      <TableCell>
                        {teacher.priceEtb > 0
                          ? `ETB ${teacher.priceEtb.toLocaleString('en-US')}`
                          : '—'}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {teacher.reviews > 0
                          ? `${teacher.rating.toFixed(1)} (${teacher.reviews} ${
                              teacher.reviews === 1 ? 'review' : 'reviews'
                            })`
                          : 'No reviews yet'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          tone={teacher.verified ? 'success' : 'muted'}
                        >
                          {teacher.verified ? 'verified' : 'not verified'}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>
                        <div className='flex justify-end'>
                          <Button
                            size='sm'
                            variant={teacher.verified ? 'outline' : 'default'}
                            disabled={updatingId === teacher.id}
                            onClick={() => toggleVerified(teacher)}
                          >
                            {teacher.verified ? 'Unverify' : 'Verify'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </PageMain>
    </>
  )
}
