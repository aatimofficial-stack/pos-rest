import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

const SESSION_COOKIE = 'fp_session'
const SESSION_MAX_AGE = 60 * 60 * 24 * 7
const MAX_FAILED_ATTEMPTS = 5
const LOCK_DURATION_MS = 15 * 60 * 1000

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET must be set to at least 16 characters in production.')
    }
    console.warn('AUTH_SECRET not set. Using insecure dev default.')
    return new TextEncoder().encode('dev-secret-please-set-AUTH_SECRET-32chars')
  }
  return new TextEncoder().encode(secret)
}

export type SessionUser = { userId: string; role: string; name: string }

export async function createSession(user: SessionUser): Promise<void> {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecret())
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_MAX_AGE,
    path: '/',
  })
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecret())
    if (typeof payload.userId !== 'string' || typeof payload.role !== 'string' || typeof payload.name !== 'string') return null
    return { userId: payload.userId, role: payload.role, name: payload.name }
  } catch { return null }
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession()
  if (!session) throw new Error('Unauthorized')
  return session
}

export function canManage(session: SessionUser): boolean {
  return session.role === 'owner' || session.role === 'manager'
}

export function isOwner(session: SessionUser): boolean {
  return session.role === 'owner'
}

export function canAccess(session: SessionUser, allowedRoles: string[]): boolean {
  return allowedRoles.includes(session.role)
}

export const LOGIN_LIMITS = { MAX_FAILED_ATTEMPTS, LOCK_DURATION_MS }

export function isUserLocked(failedAttempts: number, lockedUntil: Date | null): boolean {
  if (lockedUntil && new Date(lockedUntil).getTime() > Date.now()) return true
  return failedAttempts >= MAX_FAILED_ATTEMPTS && (lockedUntil === null || new Date(lockedUntil).getTime() > Date.now() - LOCK_DURATION_MS)
}

export function lockDurationRemaining(lockedUntil: Date | null): number {
  if (!lockedUntil) return 0
  return Math.max(0, new Date(lockedUntil).getTime() - Date.now())
}

export const PASSWORD_MIN_LENGTH = 8
export function validatePassword(password: string): { ok: boolean; error?: string } {
  if (password.length < PASSWORD_MIN_LENGTH) return { ok: false, error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.` }
  if (!/[A-Za-z]/.test(password)) return { ok: false, error: 'Password must contain at least one letter.' }
  if (!/[0-9]/.test(password)) return { ok: false, error: 'Password must contain at least one number.' }
  return { ok: true }
}

export const ROLES = ['owner', 'manager', 'cashier', 'cook', 'waiter', 'cleaner', 'delivery_boy'] as const
