import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { id } = await params
  const customer = await db.customer.findUnique({
    where: { id },
    include: {
      orders: {
        orderBy: { createdAt: 'desc' },
        include: { items: true, table: true },
        take: 100,
      },
      tabs: {
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
    },
  })

  if (!customer) {
    return NextResponse.json({ error: 'Customer not found.' }, { status: 404 })
  }

  const paidOrders = customer.orders.filter((o) => o.status === 'paid')
  const totalSpent = paidOrders.reduce((s, o) => s + o.total, 0)
  const maxOrder = paidOrders.reduce((m, o) => Math.max(m, o.total), 0)
  const openTabs = customer.tabs.filter((t) => t.status === 'open')

  return NextResponse.json({
    customer: {
      ...customer,
      totalSpent,
      visits: paidOrders.length,
      maxOrder,
      openTabs,
    },
  })
}
