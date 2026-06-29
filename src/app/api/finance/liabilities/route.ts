import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const liabilities = await db.liability.findMany({ orderBy: { name: 'asc' } })
  return NextResponse.json({ liabilities })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add liabilities.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const type = String(body?.type ?? 'current')
  const amount = Number(body?.amount ?? 0)
  const paid = Number(body?.paid ?? 0)
  const notes = body?.notes ? String(body.notes) : null
  const dueDate = body?.dueDate ? new Date(body.dueDate) : null

  if (!name || amount <= 0) {
    return NextResponse.json({ error: 'Please enter name and amount.' }, { status: 400 })
  }

  const liability = await db.liability.create({ data: { name, type, amount, paid, notes, dueDate } })
  return NextResponse.json({ liability }, { status: 201 })
}
