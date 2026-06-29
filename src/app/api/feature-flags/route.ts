import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const flags = await db.featureFlag.findMany({
    orderBy: { sortOrder: 'asc' },
  })

  return NextResponse.json({ flags })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can change feature flags.' }, { status: 403 })
  }

  const body = await req.json()
  const key = String(body?.key ?? '')
  const enabled = Boolean(body?.enabled)

  if (!key) {
    return NextResponse.json({ error: 'Missing key.' }, { status: 400 })
  }

  const flag = await db.featureFlag.update({
    where: { key },
    data: { enabled },
  })

  return NextResponse.json({ flag })
}
