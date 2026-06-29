import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const items = await db.inventoryItem.findMany({
    where: { quantity: { lte: 5 } },
    orderBy: { quantity: 'asc' },
  })

  return NextResponse.json({ items })
}
