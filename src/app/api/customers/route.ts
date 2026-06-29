import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const search = searchParams.get('search')
  const type = searchParams.get('type') // dine_in | takeaway
  const sortBy = searchParams.get('sortBy') // totalSpent | visits | loyaltyPoints | maxOrder

  const where: Record<string, unknown> = {}
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { phone: { contains: search } },
      { email: { contains: search } },
    ]
  }
  if (type && type !== 'all') {
    where.type = type
  }

  const customers = await db.customer.findMany({
    where,
    include: {
      orders: {
        where: { status: 'paid' },
        select: { total: true, createdAt: true, orderType: true },
      },
      tabs: true,
    },
    take: 500,
  })

  const enriched = customers.map((c) => {
    const paidOrders = c.orders
    const totalSpent = paidOrders.reduce((s, o) => s + o.total, 0)
    const visits = paidOrders.length
    const maxOrder = paidOrders.reduce((m, o) => Math.max(m, o.total), 0)
    const openTabsAmount = c.tabs
      .filter((t) => t.status === 'open')
      .reduce((s, t) => s + (t.amount - t.paid), 0)
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      type: c.type,
      loyaltyPoints: c.loyaltyPoints,
      totalSpent,
      visits,
      maxOrder,
      openTabsAmount,
      lastVisit: paidOrders.length > 0
        ? paidOrders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0].createdAt.toISOString()
        : null,
    }
  })

  // Sort
  if (sortBy === 'totalSpent') enriched.sort((a, b) => b.totalSpent - a.totalSpent)
  else if (sortBy === 'visits') enriched.sort((a, b) => b.visits - a.visits)
  else if (sortBy === 'loyaltyPoints') enriched.sort((a, b) => b.loyaltyPoints - a.loyaltyPoints)
  else if (sortBy === 'maxOrder') enriched.sort((a, b) => b.maxOrder - a.maxOrder)
  else enriched.sort((a, b) => a.name.localeCompare(b.name))

  return NextResponse.json({ customers: enriched })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const phone = body?.phone ? String(body.phone).trim() : null
  const email = body?.email ? String(body.email).trim() : null
  const address = body?.address ? String(body.address).trim() : null
  const type = String(body?.type ?? 'dine_in')
  const notes = body?.notes ? String(body.notes).trim() : null

  if (!name) {
    return NextResponse.json({ error: 'Please enter a customer name.' }, { status: 400 })
  }

  if (phone) {
    const existing = await db.customer.findUnique({ where: { phone } })
    if (existing) {
      return NextResponse.json({ error: 'A customer with this phone already exists.' }, { status: 400 })
    }
  }

  const customer = await db.customer.create({
    data: { name, phone, email, address, type, notes },
  })

  return NextResponse.json({ customer }, { status: 201 })
}
