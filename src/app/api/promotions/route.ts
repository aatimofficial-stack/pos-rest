import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const promotions = await db.promotion.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ promotions })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const promo = await db.promotion.create({ data: { name: String(body.name), type: String(body.type ?? 'happy_hour'), status: 'active', discountType: String(body.discountType ?? 'percentage'), discountValue: Number(body.discountValue ?? 0), startDate: body.startDate ? new Date(body.startDate) : null, endDate: body.endDate ? new Date(body.endDate) : null, dayOfWeek: body.dayOfWeek ?? null, startTime: body.startTime || null, endTime: body.endTime || null, code: body.code || null, minOrder: Math.round(Number(body.minOrder ?? 0)), maxUses: Number(body.maxUses ?? 0) } })
  return NextResponse.json({ promo }, { status: 201 })
}