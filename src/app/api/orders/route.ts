import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'
import { enqueueWrite } from '@/lib/write-queue'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const statusParam = searchParams.get('status')
  const dateFilter = searchParams.get('date')
  const cursor = searchParams.get('cursor')
  const limit = Math.min(Number(searchParams.get('limit') ?? '50'), 200)

  const where: Record<string, unknown> = { deletedAt: null }
  if (statusParam && statusParam !== 'all') {
    const statuses = statusParam.split(',').map((s) => s.trim()).filter(Boolean)
    if (statuses.length === 1) where.status = statuses[0]
    else if (statuses.length > 1) where.status = { in: statuses }
  }

  const now = new Date()
  if (dateFilter === 'today') {
    const s = new Date(now); s.setHours(0,0,0,0); const e = new Date(now); e.setHours(23,59,59,999)
    where.createdAt = { gte: s, lte: e }
  } else if (dateFilter === 'yesterday') {
    const s = new Date(now); s.setDate(s.getDate()-1); s.setHours(0,0,0,0)
    const e = new Date(now); e.setDate(e.getDate()-1); e.setHours(23,59,59,999)
    where.createdAt = { gte: s, lte: e }
  } else if (dateFilter === 'week') {
    const s = new Date(now); s.setDate(s.getDate()-7); s.setHours(0,0,0,0)
    where.createdAt = { gte: s }
  }

  if (cursor) {
    const c = await db.order.findUnique({ where: { id: cursor }, select: { createdAt: true } })
    if (c) where.createdAt = { ...(typeof where.createdAt === 'object' ? where.createdAt : {}), lt: c.createdAt }
  }

  const orders = await db.order.findMany({
    where, orderBy: { createdAt: 'desc' },
    include: { table: true, customer: true, items: { include: { modifiers: true } }, payments: true },
    take: limit + 1,
  })

  const hasMore = orders.length > limit
  const items = hasMore ? orders.slice(0, limit) : orders
  const nextCursor = hasMore ? items[items.length - 1]?.id : null

  return NextResponse.json({
    orders: items.map((o) => ({
      id: o.id, number: o.number, table: o.table?.name ?? 'Takeaway', tableId: o.tableId,
      customerId: o.customerId, customerName: o.customer?.name ?? null, orderType: o.orderType,
      status: o.status, paymentMethod: o.paymentMethod,
      subtotal: o.subtotal, tax: o.tax, discount: o.discount, serviceCharge: o.serviceCharge, tip: o.tip, total: o.total,
      notes: o.notes, voidReason: o.voidReason,
      sentAt: o.sentAt?.toISOString(), servedAt: o.servedAt?.toISOString(), paidAt: o.paidAt?.toISOString(), cancelledAt: o.cancelledAt?.toISOString(),
      createdAt: o.createdAt.toISOString(),
      items: o.items.map((it) => ({
        id: it.id, itemId: it.itemId, itemName: it.itemName, itemPrice: it.itemPrice, quantity: it.quantity,
        status: it.status, notes: it.notes, voidReason: it.voidReason,
        modifiers: it.modifiers.map((m) => ({ id: m.id, groupName: m.groupName, optionName: m.optionName, priceDelta: m.priceDelta })),
      })),
      payments: o.payments.map((p) => ({ id: p.id, method: p.method, amount: p.amount, tipAmount: p.tipAmount, reference: p.reference, receivedAt: p.receivedAt.toISOString() })),
    })),
    nextCursor, hasMore,
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })

  const body = await req.json()
  const tableId = body?.tableId ? String(body.tableId) : null
  const customerId = body?.customerId ? String(body.customerId) : null
  const orderType = String(body?.orderType ?? 'dine_in')
  const notes = body?.notes ? String(body.notes) : null
  const discount = Math.max(0, Number(body?.discount ?? 0))
  const loyaltyRedeem = Math.max(0, Number(body?.loyaltyRedeem ?? 0))
  const tipAmount = Math.max(0, Number(body?.tip ?? 0))
  const clientItems: Array<{ itemId: string; quantity: number; notes?: string; modifiers?: Array<{ groupName: string; optionName: string; priceDelta: number }> }> = body?.items ?? []

  if (!clientItems || clientItems.length === 0) return NextResponse.json({ error: 'Please add at least one item.' }, { status: 400 })

  let loyaltyEarnRate = 1.0
  let loyaltyRedeemValue = 0
  if (customerId && loyaltyRedeem > 0) {
    const customer = await db.customer.findUnique({ where: { id: customerId } })
    if (!customer) return NextResponse.json({ error: 'Customer not found.' }, { status: 404 })
    if (customer.loyaltyPoints < loyaltyRedeem) return NextResponse.json({ error: `Customer only has ${customer.loyaltyPoints} points (tried to redeem ${loyaltyRedeem}).` }, { status: 400 })
    const tier = await db.loyaltyTier.findFirst({ where: { name: { equals: customer.loyaltyTier.charAt(0).toUpperCase() + customer.loyaltyTier.slice(1) } } })
    loyaltyEarnRate = tier?.pointEarnRate ?? 1.0
    loyaltyRedeemValue = Math.round(loyaltyRedeem * (tier?.redeemRate ?? 1.0) * 100)
  }

  const taxSetting = await db.systemSetting.findUnique({ where: { key: 'taxRate' } })
  const taxRate = taxSetting ? parseFloat(taxSetting.value) : 0
  const scSetting = await db.systemSetting.findUnique({ where: { key: 'serviceChargePercent' } })
  const serviceChargePct = scSetting ? parseFloat(scSetting.value) : 0

  const menuItemIds = [...new Set(clientItems.map((i) => i.itemId))]
  const menuItems = await db.menuItem.findMany({ where: { id: { in: menuItemIds }, deletedAt: null, isAvailable: true }, select: { id: true, name: true, price: true } })
  const menuItemMap = new Map(menuItems.map((m) => [m.id, m]))

  for (const it of clientItems) {
    if (!menuItemMap.has(it.itemId)) return NextResponse.json({ error: `Item ${it.itemId} not found or unavailable.` }, { status: 400 })
  }

  let subtotal = 0
  const orderItemsData = clientItems.map((it) => {
    const mi = menuItemMap.get(it.itemId)!
    const lineSubtotal = mi.price * it.quantity
    let modifierTotal = 0
    const modifiersData = (it.modifiers ?? []).map((m) => { modifierTotal += m.priceDelta * it.quantity; return { groupName: m.groupName, optionName: m.optionName, priceDelta: m.priceDelta } })
    subtotal += lineSubtotal + modifierTotal
    return { itemId: it.itemId, itemName: mi.name, itemPrice: mi.price, quantity: it.quantity, notes: it.notes ?? null, modifiers: modifiersData.length > 0 ? { create: modifiersData } : undefined }
  })

  const totalDiscount = discount + loyaltyRedeemValue
  const taxableAmount = Math.max(0, subtotal - totalDiscount)
  const tax = Math.round(taxableAmount * taxRate)
  const serviceCharge = Math.round(taxableAmount * (serviceChargePct / 100))
  const total = taxableAmount + tax + serviceCharge + tipAmount

  // Use write queue to prevent SQLITE_BUSY when 5+ waiters order simultaneously
  // Increased transaction timeout to 30s for busy periods
  const order = await enqueueWrite(() => db.$transaction(async (tx) => {
    const existing = await tx.systemSetting.findUnique({ where: { key: '_orderCounter' } })
    const counter = await tx.systemSetting.upsert({
      where: { key: '_orderCounter' },
      update: { value: String(Number(existing?.value ?? '1000') + 1) },
      create: { key: '_orderCounter', value: '1001' },
    })
    const orderNumber = Number(counter.value)

    const newOrder = await tx.order.create({
      data: {
        number: orderNumber, tableId, customerId, orderType, status: 'sent', notes,
        subtotal, tax, discount: totalDiscount, serviceCharge, tip: tipAmount, loyaltyRedeem, total,
        sentAt: new Date(), createdBy: session.userId, items: { create: orderItemsData },
      },
      include: { items: { include: { modifiers: true } }, table: true, customer: true },
    })

    if (tableId) await tx.diningTable.update({ where: { id: tableId }, data: { status: 'occupied' } })

    if (customerId && loyaltyRedeem > 0) {
      const updated = await tx.customer.updateMany({ where: { id: customerId, loyaltyPoints: { gte: loyaltyRedeem } }, data: { loyaltyPoints: { decrement: loyaltyRedeem } } })
      if (updated.count === 0) throw new Error('Insufficient loyalty points.')
    }

    if (customerId) {
      const pointsEarned = Math.floor((total / 100) * loyaltyEarnRate)
      if (pointsEarned > 0) await tx.customer.update({ where: { id: customerId }, data: { loyaltyPoints: { increment: pointsEarned } } })
    }

    // Inventory auto-consumption
    const recipes = await tx.recipe.findMany({ where: { menuItemId: { in: menuItemIds } }, include: { ingredients: { include: { inventoryItem: true } } } })
    const recipeMap = new Map(recipes.map((r) => [r.menuItemId, r]))
    for (const it of clientItems) {
      const recipe = recipeMap.get(it.itemId)
      if (!recipe) continue
      const mi = menuItemMap.get(it.itemId)
      const itemName = mi?.name ?? it.itemId
      for (const ing of recipe.ingredients) {
        const qtyNeeded = ing.quantity * it.quantity
        await tx.inventoryItem.update({ where: { id: ing.inventoryItemId }, data: { quantity: { decrement: qtyNeeded } } })
        await tx.stockMovement.create({ data: { itemId: ing.inventoryItemId, type: 'sale', quantity: -qtyNeeded, reason: `Order #${orderNumber} — ${itemName} × ${it.quantity}`, refType: 'Order', refId: newOrder.id, createdBy: session.userId } })
      }
    }

    // Tip distribution
    if (tipAmount > 0) {
      const tip = await tx.tip.create({ data: { orderId: newOrder.id, amount: tipAmount, method: body?.tipMethod ?? 'cash' } })
      const ws = parseFloat((await tx.systemSetting.findUnique({ where: { key: 'tipPoolWaiterShare' } }))?.value ?? '0.7')
      const cs = parseFloat((await tx.systemSetting.findUnique({ where: { key: 'tipPoolCookShare' } }))?.value ?? '0.2')
      const bs = parseFloat((await tx.systemSetting.findUnique({ where: { key: 'tipPoolBusShare' } }))?.value ?? '0.1')
      const waiter = await tx.employee.findFirst({ where: { role: 'waiter', status: 'active' } })
      const cooks = await tx.employee.findMany({ where: { role: 'cook', status: 'active' } })
      const cleaners = await tx.employee.findMany({ where: { role: 'cleaner', status: 'active' } })
      const dist: Array<{ employeeId: string; sharePercent: number; amount: number }> = []
      if (waiter) dist.push({ employeeId: waiter.id, sharePercent: ws, amount: Math.round(tipAmount * ws) })
      const csp = cooks.length > 0 ? cs / cooks.length : 0
      for (const c of cooks) dist.push({ employeeId: c.id, sharePercent: csp, amount: Math.round(tipAmount * csp) })
      const bsp = cleaners.length > 0 ? bs / cleaners.length : 0
      for (const cl of cleaners) dist.push({ employeeId: cl.id, sharePercent: bsp, amount: Math.round(tipAmount * bsp) })
      if (dist.length > 0) await tx.tipDistribution.createMany({ data: dist.map((d) => ({ tipId: tip.id, ...d })) })
    }

    return newOrder
  }, { timeout: 30000, maxWait: 30000 }))

  await auditLog(session, 'create', 'Order', order.id, undefined, { number: order.number, total })
  return NextResponse.json({ order }, { status: 201 })
}
