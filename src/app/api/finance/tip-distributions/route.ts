import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const employeeId = searchParams.get('employeeId')
  const paidOut = searchParams.get('paidOut')
  const where: Record<string, unknown> = {}
  if (employeeId) where.employeeId = employeeId
  if (paidOut === 'false') where.paidOut = false
  if (paidOut === 'true') where.paidOut = true
  const distributions = await db.tipDistribution.findMany({ where, include: { employee: { select: { name: true } } }, orderBy: { paidAt: 'desc' }, take: 200 })
  const totalUnpaid = await db.tipDistribution.aggregate({ where: { paidOut: false }, _sum: { amount: true } })
  return NextResponse.json({ distributions, totalUnpaid: totalUnpaid._sum.amount ?? 0 })
}