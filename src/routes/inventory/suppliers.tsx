import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/inventory/suppliers')({
  beforeLoad: () => {
    throw redirect({
      to: '/suppliers',
      replace: true,
    })
  },
})
