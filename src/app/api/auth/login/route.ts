import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { createSession, LOGIN_LIMITS, isUserLocked, lockDurationRemaining } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const username = String(body?.username ?? '').trim().toLowerCase()
    const password = String(body?.password ?? '')
    if (!username || !password) return NextResponse.json({ error: 'Please enter both username and password.' }, { status: 400 })

    const user = await db.user.findUnique({ where: { username } })
    if (!user) return NextResponse.json({ error: 'Wrong username or password.' }, { status: 401 })

    if (isUserLocked(user.failedLoginAttempts, user.lockedUntil)) {
      const mins = Math.ceil(lockDurationRemaining(user.lockedUntil) / 60000)
      return NextResponse.json({ error: `Account locked. Try again in ${mins} minute(s).` }, { status: 429 })
    }

    const ok = await bcrypt.compare(password, user.passwordHash)
    if (!ok) {
      const newFailed = user.failedLoginAttempts + 1
      const shouldLock = newFailed >= LOGIN_LIMITS.MAX_FAILED_ATTEMPTS
      await db.user.update({ where: { id: user.id }, data: { failedLoginAttempts: newFailed, lockedUntil: shouldLock ? new Date(Date.now() + LOGIN_LIMITS.LOCK_DURATION_MS) : user.lockedUntil } })
      return NextResponse.json({ error: `Wrong username or password. ${LOGIN_LIMITS.MAX_FAILED_ATTEMPTS - newFailed} attempt(s) remaining.` }, { status: 401 })
    }

    await db.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } })
    await createSession({ userId: user.id, role: user.role, name: user.name })
    await auditLog({ userId: user.id, role: user.role, name: user.name }, 'login', 'User', user.id)

    return NextResponse.json({ id: user.id, username: user.username, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword })
  } catch (err) {
    console.error('Login error:', err)
    return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 })
  }
}
