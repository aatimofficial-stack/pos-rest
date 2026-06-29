import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const msg = await db.chatMessage.findUnique({ where: { id } })
  if (!msg) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  let readBy: string[] = []
  try { readBy = msg.readBy ? JSON.parse(msg.readBy) : [] } catch {}
  if (!readBy.includes(session.userId)) { readBy.push(session.userId); await db.chatMessage.update({ where: { id }, data: { readBy: JSON.stringify(readBy) } }) }
  return NextResponse.json({ ok: true })
}