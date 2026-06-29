import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

function genCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const isActive = searchParams.get('isActive')
  const customerId = searchParams.get('customerId')
  const where: Record<string, unknown> = {}
  if (isActive !== null) where.isActive = isActive === 'true'
  if (customerId) where.customerId = customerId
  const giftCards = await db.giftCard.findMany({ where, orderBy: { soldAt: 'desc' }, take: 200 })
  return NextResponse.json({ giftCards })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  
  if (body?.action === 'redeem') {
    const code = String(body?.code ?? '').trim().toUpperCase()
    const amount = Math.round(Number(body?.amount ?? 0))
    if (!code || amount <= 0) return NextResponse.json({ error: 'Enter code and amount.' }, { status: 400 })
    const result = await db.giftCard.updateMany({ where: { code, isActive: true, balance: { gte: amount } }, data: { balance: { decrement: amount } } })
    if (result.count === 0) {
      const card = await db.giftCard.findUnique({ where: { code } })
      if (!card) return NextResponse.json({ error: 'Gift card not found.' }, { status: 404 })
      if (!card.isActive) return NextResponse.json({ error: 'Gift card is inactive.' }, { status: 400 })
      return NextResponse.json({ error: `Insufficient balance (₨${card.balance / 100}).` }, { status: 400 })
    }
    const updated = await db.giftCard.findUnique({ where: { code } })
    return NextResponse.json({ balance: updated?.balance ?? 0, ok: true })
  }
  
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const initialBalance = Math.round(Number(body?.initialBalance ?? 0))
  if (initialBalance <= 0) return NextResponse.json({ error: 'Enter initial balance.' }, { status: 400 })
  let code = genCode()
  let exists = await db.giftCard.findUnique({ where: { code } })
  while (exists) { code = genCode(); exists = await db.giftCard.findUnique({ where: { code } }) }
  const giftCard = await db.giftCard.create({ data: { code, initialBalance, balance: initialBalance, customerId: body?.customerId || null, expiresAt: body?.expiresAt ? new Date(body.expiresAt) : null } })
  await auditLog(session, 'create', 'GiftCard', giftCard.id)
  return NextResponse.json({ giftCard }, { status: 201 })
}