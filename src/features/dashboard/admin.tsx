import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
export function AdminDashboard({name}:{name:string}){
 return (<><Header/><Main className='space-y-4'>
 <h1 className='text-2xl font-semibold'>Welcome, {name}</h1>
 <Card><CardHeader><CardTitle>Admin & owner</CardTitle></CardHeader>
 <CardContent className='space-y-3 text-sm text-muted-foreground'>
 <p>Real counts, users, teachers, bookings and payment verification live in the admin panel. No sample numbers are shown here.</p>
 <div className='flex flex-wrap gap-2'><Button asChild><Link to='/admin'>Open admin panel</Link></Button>
 <Button asChild variant='outline'><Link to='/users'>Manage users</Link></Button></div>
 </CardContent></Card></Main></>)
}
