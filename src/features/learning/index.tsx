import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  MapPin,
  PlayCircle,
  ShieldCheck,
  Star,
  UserCheck,
  Video,
  Wifi,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const lessons = ['Whole numbers', 'Fractions', 'Linear equations', 'Geometry']

export function LearningPreview() {
  return (
    <div className='min-h-svh bg-background'>
      <div className='mx-auto max-w-5xl px-6 py-8 lg:px-10'>
        <Link
          to='/dashboard'
          className='inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground'
        >
          <ArrowLeft className='size-4' /> Back to dashboard
        </Link>
        <div className='mt-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end'>
          <div>
            <p className='text-sm font-semibold text-teal'>My course</p>
            <h1 className='mt-2 text-3xl font-semibold tracking-tight'>
              Linear equations
            </h1>
            <p className='mt-2 text-sm text-muted-foreground'>
              Mathematics · Grade 8 · Teacher Dawit
            </p>
          </div>
          <div className='flex flex-wrap gap-2'>
            <span className='inline-flex items-center gap-2 rounded-full bg-[#dff4e8] px-3 py-2 text-xs font-medium text-success'>
              <Check className='size-3.5' /> Payment confirmed
            </span>
            <Button className='rounded-full bg-primary'>
              <PlayCircle className='me-2 size-4' /> Join live class
            </Button>
          </div>
        </div>
        <div className='mt-8 grid gap-6 lg:grid-cols-[1fr_0.8fr]'>
          <Card>
            <CardHeader>
              <CardTitle>Course progress</CardTitle>
              <div className='mt-3 h-3 rounded-full bg-muted'>
                <div className='h-full w-1/2 rounded-full bg-primary' />
              </div>
              <p className='mt-2 text-sm text-muted-foreground'>50% complete</p>
            </CardHeader>
            <CardContent className='space-y-2'>
              {lessons.map((lesson, index) => (
                <div
                  key={lesson}
                  className='flex items-center gap-3 rounded-xl border p-3'
                >
                  {index < 2 ? (
                    <Check className='size-4 text-success' />
                  ) : (
                    <span className='grid size-5 place-items-center rounded-full border text-xs'>
                      {index + 1}
                    </span>
                  )}
                  <span
                    className={
                      index < 2 ? 'text-muted-foreground' : 'font-medium'
                    }
                  >
                    {index + 1}. {lesson}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
          <div className='space-y-6'>
            <Card className='bg-primary text-primary-foreground'>
              <CardHeader>
                <CardTitle>Worksheet 3</CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm opacity-80'>
                  Keep both sides equal. Undo addition first, then
                  multiplication.
                </p>
                <p className='mt-5 text-2xl font-semibold'>2x + 5 = 13</p>
                <Button variant='secondary' className='mt-5 rounded-full'>
                  <Check className='me-2 size-4' /> Check answer
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Teacher notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  Good work on fractions. Practise moving terms across.
                </p>
                <Button variant='outline' className='mt-4 rounded-full'>
                  <Download className='me-2 size-4' /> Download worksheet
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
        <div className='mt-6 grid gap-6 md:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Video className='size-5 text-primary' /> Online lesson
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                Join through the confirmed Zoom or Meet link.
              </p>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex items-center gap-2 text-muted-foreground'>
                <Wifi className='size-4 text-teal' /> Before class: test sound,
                camera, and internet.
              </div>
              <div className='flex items-center gap-2 text-muted-foreground'>
                <FileText className='size-4 text-teal' /> If your internet is
                weak, turn off camera and use the worksheet.
              </div>
              <p className='rounded-lg bg-muted p-3 text-xs text-muted-foreground'>
                Screen sharing and whiteboard tools are provided by the meeting
                service, not built into Abki.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <MapPin className='size-5 text-teal' /> In-person lesson
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                Use the agreed place and time shown on your booking.
              </p>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex items-center gap-2'>
                <UserCheck className='size-4 text-teal' />
                <span>
                  <strong>Dawit Bekele</strong> ·{' '}
                  <span className='text-success'>Verified teacher</span>
                </span>
              </div>
              <p className='text-muted-foreground'>
                Addis Ababa · 18 Dec · 3:30 PM
              </p>
              <p className='rounded-lg bg-muted p-3 text-xs text-muted-foreground'>
                Check the teacher identity on arrival. Bring your book, pen, and
                printed worksheet.
              </p>
            </CardContent>
          </Card>
        </div>
        <div className='mt-6 grid gap-6 md:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <FileText className='size-5 text-teal' /> Lesson notes &
                homework
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className='text-sm leading-6 text-muted-foreground'>
                Covered: solving one-step equations. Homework: finish questions
                1–6 before Friday.
              </p>
              <Button variant='outline' className='mt-4 rounded-full'>
                <Download className='me-2 size-4' /> Download worksheet
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Star className='size-5 text-warning' /> Rate your lesson
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className='text-sm leading-6 text-muted-foreground'>
                After a completed lesson, rate your teacher or report a problem
                within 48 hours.
              </p>
              <Button variant='outline' className='mt-4 rounded-full'>
                Leave feedback
              </Button>
            </CardContent>
          </Card>
        </div>
        <Card className='mt-6 border-teal/20 bg-teal/5'>
          <CardContent className='flex gap-3 p-5'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <p className='text-sm leading-6 text-muted-foreground'>
              <strong className='text-foreground'>Child safety:</strong> a
              parent manages the account and receives the class link. An adult
              should be nearby, lessons are not recorded without consent, and
              teacher contact remains known to the parent.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
