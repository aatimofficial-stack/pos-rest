import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const tiers = await db.loyaltyTier.findMany({ orderBy: { minPoints: 'asc' } })
  return NextResponse.json({ tiers })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const tier = await db.loyaltyTier.create({ data: { name: String(body.name), minPoints: Number(body.minPoints), pointEarnRate: Number(body.pointEarnRate ?? 1.0), redeemRate: Number(body.redeemRate ?? 1.0), perkDescription: body.perkDescription || null, color: body.color || '#92400e' } })
  return NextResponse.json({ tier }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const { id, ...data } = body
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 })
  const tier = await db.loyaltyTier.update({ where: { id }, data })
  return NextResponse.json({ tier })
}