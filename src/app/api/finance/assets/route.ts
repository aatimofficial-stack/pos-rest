import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const assets = await db.asset.findMany({ orderBy: { name: 'asc' } })
  return NextResponse.json({ assets })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add assets.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const type = String(body?.type ?? 'current')
  const value = Number(body?.value ?? 0)
  const depreciationRate = Number(body?.depreciationRate ?? 0)
  const notes = body?.notes ? String(body.notes) : null
  const purchaseDate = body?.purchaseDate ? new Date(body.purchaseDate) : null

  if (!name || value <= 0) {
    return NextResponse.json({ error: 'Please enter name and value.' }, { status: 400 })
  }

  const asset = await db.asset.create({ data: { name, type, value, currentValue: value, depreciationRate, notes, purchaseDate } })
  return NextResponse.json({ asset }, { status: 201 })
}
