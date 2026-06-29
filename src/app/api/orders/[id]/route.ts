import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'
import { enqueueWrite } from '@/lib/write-queue'

const VALID_STATUSES: Record<string, string[]> = {
  new: ['sent', 'cancelled'], sent: ['cooking', 'cancelled'], cooking: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'], served: ['paid', 'cancelled'], paid: ['refunded'], cancelled: [], refunded: [],
}
const VALID_ITEM_STATUSES = ['pending', 'cooking', 'ready', 'served', 'cancelled']

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  const { id } = await params
  const order = await db.order.findUnique({ where: { id }, include: { items: { include: { modifiers: true } }, table: true, customer: true, payments: true } })
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
  return NextResponse.json({ order })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const action = String(body?.action ?? 'status')
  const clientVersion = body?.version as number | undefined

  const order = await db.order.findUnique({ where: { id }, include: { items: true } })
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })

  if (clientVersion !== undefined && clientVersion !== order.version) {
    return NextResponse.json({ error: 'Order modified by another terminal. Refresh and try again.' }, { status: 409 })
  }

  // ITEM STATUS
  if (action === 'item-status') {
    const itemId = String(body?.itemId ?? '')
    const itemStatus = String(body?.itemStatus ?? '')
    if (!VALID_ITEM_STATUSES.includes(itemStatus)) return NextResponse.json({ error: 'Invalid item status.' }, { status: 400 })
    const item = order.items.find((it) => it.id === itemId)
    if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 })

    await db.$transaction(async (tx) => {
      await tx.orderItem.update({ where: { id: itemId }, data: { status: itemStatus } })
      const refreshed = await tx.order.findUnique({ where: { id }, include: { items: true } })
      if (refreshed) {
        const allReady = refreshed.items.length > 0 && refreshed.items.every((it) => ['ready', 'served', 'cancelled'].includes(it.status))
        const allServed = refreshed.items.length > 0 && refreshed.items.every((it) => it.status === 'served' || it.status === 'cancelled')
        const updateData: Record<string, unknown> = { version: { increment: 1 } }
        if (allServed && refreshed.status === 'ready') { updateData.status = 'served'; updateData.servedAt = new Date() }
        else if (allReady && ['sent', 'cooking'].includes(refreshed.status)) { updateData.status = 'ready' }
        else if (itemStatus === 'cooking' && refreshed.status === 'sent') { updateData.status = 'cooking' }
        await tx.order.update({ where: { id }, data: updateData })
      }
    })
    return NextResponse.json({ ok: true })
  }

  // VOID / CANCEL
  if (action === 'void' || (body?.status === 'cancelled' && order.status !== 'cancelled')) {
    if (!canManage(session) && session.role !== 'cashier' && session.role !== 'waiter') return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
    const voidReason = String(body?.reason ?? body?.voidReason ?? '')
    if (!voidReason) return NextResponse.json({ error: 'Please provide a void reason.' }, { status: 400 })

    await db.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: session.userId, voidReason, version: { increment: 1 } } })
      // Restock
      const movements = await tx.stockMovement.findMany({ where: { refType: 'Order', refId: id, type: 'sale' } })
      for (const m of movements) {
        await tx.inventoryItem.update({ where: { id: m.itemId }, data: { quantity: { increment: -m.quantity } } })
        await tx.stockMovement.create({ data: { itemId: m.itemId, type: 'adjustment', quantity: -m.quantity, reason: `Restock from voided order`, refType: 'Order', refId: id, createdBy: session.userId } })
      }
      // Reverse loyalty
      if (order.customerId) {
        const ptsEarned = Math.floor((order.total / 100) * 1.0)
        const netAdj = order.loyaltyRedeem - ptsEarned
        if (netAdj !== 0) await tx.customer.update({ where: { id: order.customerId }, data: { loyaltyPoints: { increment: netAdj } } })
      }
      if (order.tableId) await tx.diningTable.update({ where: { id: order.tableId }, data: { status: 'cleaning' } })
    })
    await auditLog(session, 'void', 'Order', id, { status: order.status }, { status: 'cancelled', reason: voidReason })
    return NextResponse.json({ ok: true })
  }

  // REFUND
  if (action === 'refund') {
    if (!canManage(session)) return NextResponse.json({ error: 'Only owner or manager can refund.' }, { status: 403 })
    if (order.status !== 'paid') return NextResponse.json({ error: 'Only paid orders can be refunded.' }, { status: 400 })
    const refundReason = String(body?.reason ?? '')
    if (!refundReason) return NextResponse.json({ error: 'Please provide a refund reason.' }, { status: 400 })
    const refundMethod = String(body?.method ?? 'cash')

    await db.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'refunded', cancelledAt: new Date(), cancelledBy: session.userId, voidReason: `REFUND: ${refundReason}`, version: { increment: 1 } } })
      await tx.expense.create({ data: { category: 'Refund', amount: -order.total, note: `Refund for order #${order.number} — ${refundReason}`, type: 'refund', paymentMethod: refundMethod, createdBy: session.userId } })
      if (order.tableId) await tx.diningTable.update({ where: { id: order.tableId }, data: { status: 'cleaning' } })
    })
    await auditLog(session, 'refund', 'Order', id, { status: 'paid' }, { status: 'refunded', reason: refundReason })
    return NextResponse.json({ ok: true })
  }

  // PAY — allow paying from sent, cooking, ready, or served (cashiers shouldn't be blocked)
  if (action === 'pay' || (body?.status === 'paid' && order.status !== 'paid')) {
    if (order.status === 'paid') return NextResponse.json({ error: 'Order already paid.' }, { status: 400 })
    if (order.status === 'cancelled' || order.status === 'refunded') return NextResponse.json({ error: `Cannot pay a ${order.status} order.` }, { status: 400 })

    const method = String(body?.paymentMethod ?? body?.method ?? 'cash')
    const reference = body?.reference ? String(body.reference) : null
    const tipAmount = Math.max(0, Number(body?.tip ?? 0))

    // Allow paying from any active status (sent, cooking, ready, served)
    const result = await db.order.updateMany({ where: { id, status: { in: ['sent', 'cooking', 'ready', 'served'] } }, data: { status: 'paid', paymentMethod: method, paidAt: new Date(), tip: tipAmount, version: { increment: 1 } } })
    if (result.count === 0) {
      const fresh = await db.order.findUnique({ where: { id }, select: { status: true } })
      return NextResponse.json({ error: fresh?.status === 'paid' ? 'Order was just paid by another terminal.' : `Cannot pay order in "${fresh?.status}" state.` }, { status: 409 })
    }

    await db.payment.create({ data: { orderId: id, method, amount: order.total, tipAmount, reference, receivedBy: session.userId } })

    if (tipAmount > 0) {
      const tip = await db.tip.create({ data: { orderId: id, amount: tipAmount, method } })
      const ws = parseFloat((await db.systemSetting.findUnique({ where: { key: 'tipPoolWaiterShare' } }))?.value ?? '0.7')
      const cs = parseFloat((await db.systemSetting.findUnique({ where: { key: 'tipPoolCookShare' } }))?.value ?? '0.2')
      const bs = parseFloat((await db.systemSetting.findUnique({ where: { key: 'tipPoolBusShare' } }))?.value ?? '0.1')
      const waiter = await db.employee.findFirst({ where: { role: 'waiter', status: 'active' } })
      const cooks = await db.employee.findMany({ where: { role: 'cook', status: 'active' } })
      const cleaners = await db.employee.findMany({ where: { role: 'cleaner', status: 'active' } })
      const dist: Array<{ employeeId: string; sharePercent: number; amount: number }> = []
      if (waiter) dist.push({ employeeId: waiter.id, sharePercent: ws, amount: Math.round(tipAmount * ws) })
      const csp = cooks.length > 0 ? cs / cooks.length : 0
      for (const c of cooks) dist.push({ employeeId: c.id, sharePercent: csp, amount: Math.round(tipAmount * csp) })
      const bsp = cleaners.length > 0 ? bs / cleaners.length : 0
      for (const cl of cleaners) dist.push({ employeeId: cl.id, sharePercent: bsp, amount: Math.round(tipAmount * bsp) })
      if (dist.length > 0) await db.tipDistribution.createMany({ data: dist.map((d) => ({ tipId: tip.id, ...d })) })
    }

    if (order.tableId) await db.diningTable.update({ where: { id: order.tableId }, data: { status: 'cleaning' } })
    await auditLog(session, 'pay', 'Order', id, { status: order.status }, { status: 'paid', method, tip: tipAmount })
    return NextResponse.json({ ok: true })
  }

  // TRANSFER TABLE
  if (action === 'transfer') {
    const newTableId = body?.tableId ? String(body.tableId) : null
    if (!newTableId) return NextResponse.json({ error: 'Pick a destination table.' }, { status: 400 })
    if (newTableId === order.tableId) return NextResponse.json({ error: 'Order is already on that table.' }, { status: 400 })
    const target = await db.diningTable.findUnique({ where: { id: newTableId } })
    if (!target) return NextResponse.json({ error: 'Target table not found.' }, { status: 404 })

    await db.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { tableId: newTableId, version: { increment: 1 } } })
      // Mark new table occupied; old table goes to cleaning only if no other active orders remain
      await tx.diningTable.update({ where: { id: newTableId }, data: { status: 'occupied' } })
      if (order.tableId) {
        const remaining = await tx.order.count({ where: { tableId: order.tableId, status: { in: ['new', 'sent', 'cooking', 'ready', 'served'] } } })
        if (remaining === 0) await tx.diningTable.update({ where: { id: order.tableId }, data: { status: 'cleaning' } })
      }
    })
    await auditLog(session, 'transfer', 'Order', id, { tableId: order.tableId }, { tableId: newTableId })
    return NextResponse.json({ ok: true })
  }

  // GENERIC STATUS
  if (body?.status) {
    const newStatus = String(body.status)
    const allowed = VALID_STATUSES[order.status] ?? []
    if (!allowed.includes(newStatus) && !canManage(session)) return NextResponse.json({ error: `Cannot change from "${order.status}" to "${newStatus}".` }, { status: 400 })

    const updateData: Record<string, unknown> = { status: newStatus, version: { increment: 1 } }
    if (newStatus === 'cooking' && !order.sentAt) updateData.sentAt = new Date()
    if (newStatus === 'served') updateData.servedAt = new Date()
    await db.order.update({ where: { id }, data: updateData })
    if (order.tableId && newStatus === 'cancelled') await db.diningTable.update({ where: { id: order.tableId }, data: { status: 'cleaning' } })
    await auditLog(session, 'update_status', 'Order', id, { status: order.status }, { status: newStatus })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Only owner or manager.' }, { status: 403 })
  const { id } = await params
  const order = await db.order.findUnique({ where: { id } })
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
  if (order.status === 'paid') return NextResponse.json({ error: 'Cannot delete paid order. Use refund.' }, { status: 400 })
  await db.order.update({ where: { id }, data: { deletedAt: new Date() } })
  await auditLog(session, 'delete', 'Order', id)
  return NextResponse.json({ ok: true })
}
