import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const channelId = searchParams.get('channelId')

  if (!channelId) {
    return NextResponse.json({ error: 'Missing channelId.' }, { status: 400 })
  }

  const messages = await db.chatMessage.findMany({
    where: { channelId },
    orderBy: { createdAt: 'asc' },
    take: 500,
  })

  return NextResponse.json({
    messages: messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      senderName: m.senderName,
      senderRole: m.senderRole,
      text: m.text,
      customerId: m.customerId,
      createdAt: m.createdAt.toISOString(),
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const channelId = String(body?.channelId ?? '')
  const text = String(body?.text ?? '').trim()
  const customerId = body?.customerId ? String(body.customerId) : null

  if (!channelId || !text) {
    return NextResponse.json({ error: 'Missing channel or message.' }, { status: 400 })
  }

  const message = await db.chatMessage.create({
    data: {
      channelId,
      senderId: session.userId,
      senderName: session.name,
      senderRole: session.role,
      text,
      customerId,
    },
  })

  return NextResponse.json({ message }, { status: 201 })
}
