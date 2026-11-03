import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/rbac/permissions')({
  beforeLoad: () => {
    throw redirect({
      to: '/settings/security/permissions' as any,
      replace: true,
    })
  },
  component: () => null,
})
