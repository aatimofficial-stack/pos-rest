import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const settings = await db.systemSetting.findMany()
  const map: Record<string, string> = {}
  for (const s of settings) {
    map[s.key] = s.value
  }

  return NextResponse.json({ settings: map })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can change settings.' }, { status: 403 })
  }

  const body = await req.json()
  const updates: Record<string, string> = body?.settings ?? {}

  const allowedKeys = ['restaurantName', 'currency', 'taxRate', 'orderNumberStart']
  for (const [key, value] of Object.entries(updates)) {
    if (!allowedKeys.includes(key)) continue
    await db.systemSetting.upsert({
      where: { key },
      update: { value: String(value) },
      create: { key, value: String(value) },
    })
  }

  return NextResponse.json({ ok: true })
}
