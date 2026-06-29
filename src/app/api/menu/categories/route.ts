import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const categories = await db.menuCategory.findMany({
    orderBy: { sortOrder: 'asc' },
    include: {
      items: {
        orderBy: { sortOrder: 'asc' },
      },
    },
  })

  return NextResponse.json({ categories })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const emoji = String(body?.emoji ?? '🍽️').trim() || '🍽️'
  const sortOrder = Number(body?.sortOrder ?? 0)

  if (!name) {
    return NextResponse.json({ error: 'Please enter a category name.' }, { status: 400 })
  }

  const category = await db.menuCategory.create({
    data: { name, emoji, sortOrder },
  })

  return NextResponse.json({ category }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')
  const name = String(body?.name ?? '').trim()
  const emoji = String(body?.emoji ?? '🍽️').trim() || '🍽️'
  const sortOrder = Number(body?.sortOrder ?? 0)

  if (!id || !name) {
    return NextResponse.json({ error: 'Missing id or name.' }, { status: 400 })
  }

  const category = await db.menuCategory.update({
    where: { id },
    data: { name, emoji, sortOrder },
  })

  return NextResponse.json({ category })
}
