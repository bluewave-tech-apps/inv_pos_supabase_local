export interface AuthUser {
  id: string
  email: string
  fullName?: string | null
  avatarUrl?: string | null
  roles: string[]
  permissions: string[]
  createdAt: string
}

export interface AuthSession {
  accessToken: string
  refreshToken: string
  user: AuthUser
  expiresAt: number
}

export interface AuthState {
  user: AuthUser | null
  session: AuthSession | null
  isAuthenticated: boolean
  isLoading: boolean
}
