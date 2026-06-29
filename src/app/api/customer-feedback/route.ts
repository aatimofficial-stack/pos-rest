import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { notifyManagers } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const resolved = searchParams.get('resolved')
  const where: Record<string, unknown> = {}
  if (resolved === 'true') where.resolvedAt = { not: null }
  if (resolved === 'false') where.resolvedAt = null
  const feedback = await db.customerFeedback.findMany({ where, orderBy: { createdAt: 'desc' }, include: { customer: { select: { name: true } } }, take: 200 })
  return NextResponse.json({ feedback })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const customerId = String(body?.customerId ?? '')
  const rating = Math.max(1, Math.min(5, Number(body?.rating ?? 5)))
  const category = String(body?.category ?? 'other')
  const comments = body?.comments ? String(body.comments) : null
  if (!customerId) return NextResponse.json({ error: 'Missing customer.' }, { status: 400 })
  const feedback = await db.customerFeedback.create({ data: { customerId, rating, category, comments } })
  if (rating <= 2) await notifyManagers('feedback', 'Low customer feedback', `Rating: ${rating}/5 — ${comments ?? 'No comments'}`, 'customers')
  return NextResponse.json({ feedback }, { status: 201 })
}