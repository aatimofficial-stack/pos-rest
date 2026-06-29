import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const entity = searchParams.get('entity')
  const action = searchParams.get('action')
  const cursor = searchParams.get('cursor')
  const limit = Math.min(Number(searchParams.get('limit') ?? '100'), 200)
  const where: Record<string, unknown> = {}
  if (entity && entity !== 'all') where.entity = entity
  if (action) where.action = { contains: action }
  if (cursor) { const c = await db.auditLog.findUnique({ where: { id: cursor }, select: { at: true } }); if (c) where.at = { lt: c.at } }
  const logs = await db.auditLog.findMany({ where, orderBy: { at: 'desc' }, take: limit + 1 })
  const hasMore = logs.length > limit
  const items = hasMore ? logs.slice(0, limit) : logs
  const nextCursor = hasMore ? items[items.length - 1]?.id : null
  return NextResponse.json({ logs: items, nextCursor, hasMore })
}