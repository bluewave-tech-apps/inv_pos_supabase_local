import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/employees/invite')({
  beforeLoad: () => {
    throw redirect({
      to: '/employees',
      search: {
        invite: true,
      },
    })
  },
  component: () => null,
})
