import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const tables = await db.diningTable.findMany({
    orderBy: { name: 'asc' },
    include: {
      orders: {
        where: { status: { in: ['new', 'sent', 'cooking', 'ready', 'served'] } },
        select: { id: true, number: true, total: true, status: true, createdAt: true },
      },
    },
  })

  return NextResponse.json({ tables })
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
  const seats = Number(body?.seats ?? 4)
  const location = body?.location ? String(body.location).trim() : null
  const x = Number(body?.x ?? 0)
  const y = Number(body?.y ?? 0)

  if (!name) {
    return NextResponse.json({ error: 'Please enter a table name.' }, { status: 400 })
  }

  const table = await db.diningTable.create({
    data: { name, seats, location, x, y },
  })

  return NextResponse.json({ table }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')
  if (!id) {
    return NextResponse.json({ error: 'Missing table id.' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}

  if (body?.status) {
    const status = String(body.status)
    const validStatuses = ['open', 'occupied', 'reserved', 'cleaning']
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status.' }, { status: 400 })
    }
    data.status = status
  }

  // Floor plan + edit fields — owner/manager only
  const canEdit = ['owner', 'manager'].includes(session.role)
  if (canEdit) {
    if (body?.name !== undefined) data.name = String(body.name)
    if (body?.seats !== undefined) data.seats = Number(body.seats)
    if (body?.location !== undefined) data.location = body.location ? String(body.location) : null
    if (body?.x !== undefined) data.x = Math.max(0, Math.round(Number(body.x)))
    if (body?.y !== undefined) data.y = Math.max(0, Math.round(Number(body.y)))
    if (body?.width !== undefined) data.width = Math.max(40, Math.round(Number(body.width)))
    if (body?.height !== undefined) data.height = Math.max(40, Math.round(Number(body.height)))
    if (body?.shape !== undefined) {
      const shape = String(body.shape)
      if (['rect', 'circle'].includes(shape)) data.shape = shape
    }
    if (body?.sectionId !== undefined) data.sectionId = body.sectionId ? String(body.sectionId) : null
  } else if (Object.keys(body).some((k) => ['name', 'seats', 'location', 'x', 'y', 'width', 'height', 'shape', 'sectionId'].includes(k))) {
    return NextResponse.json({ error: 'Only owner or manager can edit table details.' }, { status: 403 })
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })
  }

  const table = await db.diningTable.update({
    where: { id },
    data,
  })

  return NextResponse.json({ table })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const id = String(searchParams.get('id') ?? '')

  if (!id) {
    return NextResponse.json({ error: 'Missing table id.' }, { status: 400 })
  }

  await db.diningTable.delete({ where: { id } })

  return NextResponse.json({ ok: true })
}
