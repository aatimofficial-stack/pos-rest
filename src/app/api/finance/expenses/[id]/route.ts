import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

// PUT — edit an existing expense
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can edit expenses.' }, { status: 403 })
  }

  const { id } = await params
  const body = await req.json()
  const category = String(body?.category ?? '').trim()
  const amount = Number(body?.amount ?? 0)
  const note = body?.note ? String(body.note).trim() : null
  const type = String(body?.type ?? 'business')
  const date = body?.date ? new Date(body.date) : undefined

  if (!category || amount <= 0) {
    return NextResponse.json({ error: 'Please enter category and amount.' }, { status: 400 })
  }

  const existing = await db.expense.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Expense not found.' }, { status: 404 })
  }

  const data: Record<string, unknown> = { category, amount, note, type }
  if (date) data.date = date
  if (body?.paymentMethod !== undefined) data.paymentMethod = String(body.paymentMethod)

  const expense = await db.expense.update({ where: { id }, data })
  return NextResponse.json({ expense })
}

// DELETE — delete an expense
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can delete expenses.' }, { status: 403 })
  }

  const { id } = await params
  const existing = await db.expense.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Expense not found.' }, { status: 404 })
  }

  await db.expense.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
