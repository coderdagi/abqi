import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
export function SignIn2() {
  return (
    <main className='mx-auto max-w-md px-4 py-16 text-center'>
      <h1 className='text-2xl font-semibold'>Sign in to Abqi</h1>
      <p className='mt-2 text-sm text-muted-foreground'>This page moved.</p>
      <Button asChild className='mt-6'><Link to='/sign-in'>Go to sign-in</Link></Button>
    </main>
  )
}
