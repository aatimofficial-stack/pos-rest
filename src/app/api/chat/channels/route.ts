import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const channels = await db.chatChannel.findMany({
    orderBy: { name: 'asc' },
    include: {
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  })

  return NextResponse.json({
    channels: channels.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      isGroup: c.isGroup,
      lastMessage: c.messages[0]
        ? {
            text: c.messages[0].text,
            sender: c.messages[0].senderName,
            createdAt: c.messages[0].createdAt.toISOString(),
          }
        : null,
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const type = String(body?.type ?? 'staff')
  const isGroup = Boolean(body?.isGroup ?? true)

  if (!name) {
    return NextResponse.json({ error: 'Please enter a channel name.' }, { status: 400 })
  }

  const channel = await db.chatChannel.create({ data: { name, type, isGroup } })
  return NextResponse.json({ channel }, { status: 201 })
}
