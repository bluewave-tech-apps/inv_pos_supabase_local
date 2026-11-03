import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/rbac/roles')({
  beforeLoad: () => {
    throw redirect({
      to: '/settings/security/roles' as any,
      replace: true,
    })
  },
  component: () => null,
})
