import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const vendors = await db.vendor.findMany({
    orderBy: { name: 'asc' },
    include: {
      bills: { orderBy: { createdAt: 'desc' }, take: 10 },
      payments: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  })

  return NextResponse.json({ vendors })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add vendors.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const phone = body?.phone ? String(body.phone) : null
  const email = body?.email ? String(body.email) : null
  const address = body?.address ? String(body.address) : null
  const balance = Number(body?.balance ?? 0)
  const notes = body?.notes ? String(body.notes) : null

  if (!name) {
    return NextResponse.json({ error: 'Please enter a vendor name.' }, { status: 400 })
  }

  const vendor = await db.vendor.create({ data: { name, phone, email, address, balance, notes } })
  return NextResponse.json({ vendor }, { status: 201 })
}
