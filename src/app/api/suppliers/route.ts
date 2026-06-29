import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const suppliers = await db.supplier.findMany({
    orderBy: { name: 'asc' },
    include: {
      purchaseOrders: { select: { id: true, number: true, status: true, total: true, createdAt: true } },
    },
  })

  return NextResponse.json({ suppliers })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add suppliers.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const phone = body?.phone ? String(body.phone).trim() : null
  const email = body?.email ? String(body.email).trim() : null
  const address = body?.address ? String(body.address).trim() : null
  const notes = body?.notes ? String(body.notes).trim() : null

  if (!name) {
    return NextResponse.json({ error: 'Please enter a supplier name.' }, { status: 400 })
  }

  const supplier = await db.supplier.create({ data: { name, phone, email, address, notes } })
  return NextResponse.json({ supplier }, { status: 201 })
}
