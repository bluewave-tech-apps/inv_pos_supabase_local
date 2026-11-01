export type SystemRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'STORE_MANAGER'
  | 'CASHIER'
  | 'KITCHEN_STAFF'
  | 'INVENTORY_CLERK'

export type PermissionAction =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  | 'MANAGE'

export type PermissionSubject =
  | 'INVENTORY'
  | 'ORDERS'
  | 'TABLES'
  | 'USERS'
  | 'REPORTS'
  | 'EVENTS'

export interface RoleEntity {
  id: string
  name: string
  description?: string | null
  userCount: number
  permissions: {
    id: string
    action: string
    subject: string
  }[]
}

export interface PermissionEntity {
  id: string
  action: PermissionAction
  subject: PermissionSubject
  description?: string | null
}
