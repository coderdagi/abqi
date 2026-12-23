import { createFileRoute } from '@tanstack/react-router'
import { DemoRouteBanner } from '@/components/live-data-notice'
import { Chats } from '@/features/chats'

export const Route = createFileRoute('/_authenticated/chats/')({
  component: () => (
    <>
      <DemoRouteBanner />
      <Chats />
    </>
  ),
})
