// Script to generate all new API route files
import { writeFileSync, mkdirSync } from 'fs'

const routes: Record<string, string> = {
  // Reservations
  'src/app/api/reservations/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.reservedAt = r }
  const reservations = await db.reservation.findMany({ where, orderBy: { reservedAt: 'asc' }, include: { table: true }, take: 200 })
  return NextResponse.json({ reservations })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const customerName = String(body?.customerName ?? '').trim()
  const customerPhone = body?.customerPhone ? String(body.customerPhone) : null
  const customerId = body?.customerId ? String(body.customerId) : null
  const partySize = Number(body?.partySize ?? 2)
  const tableId = body?.tableId ? String(body.tableId) : null
  const reservedAt = body?.reservedAt ? new Date(body.reservedAt) : new Date()
  const durationMins = Number(body?.durationMins ?? 90)
  const deposit = Math.round(Number(body?.deposit ?? 0))
  const notes = body?.notes ? String(body.notes) : null
  if (!customerName) return NextResponse.json({ error: 'Enter customer name.' }, { status: 400 })
  // Check table overlap
  if (tableId) {
    const start = new Date(reservedAt.getTime() - durationMins * 60000)
    const end = new Date(reservedAt.getTime() + durationMins * 60000)
    const overlap = await db.reservation.findFirst({ where: { tableId, status: { in: ['confirmed', 'seated'] }, reservedAt: { gte: start, lte: end } } })
    if (overlap) return NextResponse.json({ error: 'Table already reserved for this time slot.' }, { status: 400 })
  }
  const reservation = await db.reservation.create({ data: { customerName, customerPhone, customerId, partySize, tableId, reservedAt, durationMins, deposit, notes, createdBy: session.userId } })
  await auditLog(session, 'create', 'Reservation', reservation.id)
  return NextResponse.json({ reservation }, { status: 201 })
}`,

  'src/app/api/reservations/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) data.status = String(body.status)
  if (body?.partySize) data.partySize = Number(body.partySize)
  if (body?.tableId !== undefined) data.tableId = body.tableId || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const reservation = await db.reservation.update({ where: { id }, data })
  await auditLog(session, 'update', 'Reservation', id)
  return NextResponse.json({ reservation })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const { id } = await params
  await db.reservation.delete({ where: { id } })
  await auditLog(session, 'delete', 'Reservation', id)
  return NextResponse.json({ ok: true })
}`,

  // Notifications
  'src/app/api/notifications/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const take = Math.min(Number(searchParams.get('take') ?? '50'), 200)
  const notifications = await db.notification.findMany({
    where: { OR: [{ userId: session.userId }, { userId: null }] },
    orderBy: { createdAt: 'desc' }, take,
  })
  const unreadCount = notifications.filter((n) => !n.read).length
  return NextResponse.json({ notifications, unreadCount })
}`,

  'src/app/api/notifications/[id]/read/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  await db.notification.update({ where: { id }, data: { read: true } })
  return NextResponse.json({ ok: true })
}`,

  'src/app/api/notifications/read-all/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(_req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  await db.notification.updateMany({ where: { OR: [{ userId: session.userId }, { userId: null }], read: false }, data: { read: true } })
  return NextResponse.json({ ok: true })
}`,

  // Loyalty Tiers
  'src/app/api/loyalty-tiers/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const tiers = await db.loyaltyTier.findMany({ orderBy: { minPoints: 'asc' } })
  return NextResponse.json({ tiers })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const tier = await db.loyaltyTier.create({ data: { name: String(body.name), minPoints: Number(body.minPoints), pointEarnRate: Number(body.pointEarnRate ?? 1.0), redeemRate: Number(body.redeemRate ?? 1.0), perkDescription: body.perkDescription || null, color: body.color || '#92400e' } })
  return NextResponse.json({ tier }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const { id, ...data } = body
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 })
  const tier = await db.loyaltyTier.update({ where: { id }, data })
  return NextResponse.json({ tier })
}`,

  'src/app/api/loyalty-tiers/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.loyaltyTier.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Gift Cards
  'src/app/api/gift-cards/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

function genCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const isActive = searchParams.get('isActive')
  const customerId = searchParams.get('customerId')
  const where: Record<string, unknown> = {}
  if (isActive !== null) where.isActive = isActive === 'true'
  if (customerId) where.customerId = customerId
  const giftCards = await db.giftCard.findMany({ where, orderBy: { soldAt: 'desc' }, take: 200 })
  return NextResponse.json({ giftCards })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  
  if (body?.action === 'redeem') {
    const code = String(body?.code ?? '').trim().toUpperCase()
    const amount = Math.round(Number(body?.amount ?? 0))
    if (!code || amount <= 0) return NextResponse.json({ error: 'Enter code and amount.' }, { status: 400 })
    const result = await db.giftCard.updateMany({ where: { code, isActive: true, balance: { gte: amount } }, data: { balance: { decrement: amount } } })
    if (result.count === 0) {
      const card = await db.giftCard.findUnique({ where: { code } })
      if (!card) return NextResponse.json({ error: 'Gift card not found.' }, { status: 404 })
      if (!card.isActive) return NextResponse.json({ error: 'Gift card is inactive.' }, { status: 400 })
      return NextResponse.json({ error: \`Insufficient balance (₨\${card.balance / 100}).\` }, { status: 400 })
    }
    const updated = await db.giftCard.findUnique({ where: { code } })
    return NextResponse.json({ balance: updated?.balance ?? 0, ok: true })
  }
  
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const initialBalance = Math.round(Number(body?.initialBalance ?? 0))
  if (initialBalance <= 0) return NextResponse.json({ error: 'Enter initial balance.' }, { status: 400 })
  let code = genCode()
  let exists = await db.giftCard.findUnique({ where: { code } })
  while (exists) { code = genCode(); exists = await db.giftCard.findUnique({ where: { code } }) }
  const giftCard = await db.giftCard.create({ data: { code, initialBalance, balance: initialBalance, customerId: body?.customerId || null, expiresAt: body?.expiresAt ? new Date(body.expiresAt) : null } })
  await auditLog(session, 'create', 'GiftCard', giftCard.id)
  return NextResponse.json({ giftCard }, { status: 201 })
}`,

  'src/app/api/gift-cards/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const giftCard = await db.giftCard.findUnique({ where: { id } })
  if (!giftCard) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  return NextResponse.json({ giftCard })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.isActive !== undefined) data.isActive = Boolean(body.isActive)
  if (body?.expiresAt !== undefined) data.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null
  const giftCard = await db.giftCard.update({ where: { id }, data })
  return NextResponse.json({ giftCard })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.giftCard.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Customer Feedback
  'src/app/api/customer-feedback/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { notifyManagers } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const resolved = searchParams.get('resolved')
  const where: Record<string, unknown> = {}
  if (resolved === 'true') where.resolvedAt = { not: null }
  if (resolved === 'false') where.resolvedAt = null
  const feedback = await db.customerFeedback.findMany({ where, orderBy: { createdAt: 'desc' }, include: { customer: { select: { name: true } } }, take: 200 })
  return NextResponse.json({ feedback })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const customerId = String(body?.customerId ?? '')
  const rating = Math.max(1, Math.min(5, Number(body?.rating ?? 5)))
  const category = String(body?.category ?? 'other')
  const comments = body?.comments ? String(body.comments) : null
  if (!customerId) return NextResponse.json({ error: 'Missing customer.' }, { status: 400 })
  const feedback = await db.customerFeedback.create({ data: { customerId, rating, category, comments } })
  if (rating <= 2) await notifyManagers('feedback', 'Low customer feedback', \`Rating: \${rating}/5 — \${comments ?? 'No comments'}\`, 'customers')
  return NextResponse.json({ feedback }, { status: 201 })
}`,

  'src/app/api/customer-feedback/[id]/resolve/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  await db.customerFeedback.update({ where: { id }, data: { resolvedAt: new Date(), resolvedBy: session.userId } })
  return NextResponse.json({ ok: true })
}`,

  // Table Sections
  'src/app/api/table-sections/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const sections = await db.tableSection.findMany({ include: { tables: true, waiter: { select: { name: true } } }, orderBy: { name: 'asc' } })
  return NextResponse.json({ sections })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const section = await db.tableSection.create({ data: { name: String(body.name), color: body.color || '#3b82f6', waiterId: body.waiterId || null } })
  await auditLog(session, 'create', 'TableSection', section.id)
  return NextResponse.json({ section }, { status: 201 })
}`,

  'src/app/api/table-sections/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.color !== undefined) data.color = String(body.color)
  if (body?.waiterId !== undefined) data.waiterId = body.waiterId || null
  const section = await db.tableSection.update({ where: { id }, data })
  await auditLog(session, 'update', 'TableSection', id)
  return NextResponse.json({ section })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const tableCount = await db.diningTable.count({ where: { sectionId: id, deletedAt: null } })
  if (tableCount > 0) return NextResponse.json({ error: \`Section has \${tableCount} table(s). Move them first.\` }, { status: 400 })
  await db.tableSection.delete({ where: { id } })
  await auditLog(session, 'delete', 'TableSection', id)
  return NextResponse.json({ ok: true })
}`,

  // Branches
  'src/app/api/branches/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const branches = await db.branch.findMany({ where: { isActive: true } })
  return NextResponse.json({ branches })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const branch = await db.branch.create({ data: { name: String(body.name), address: body.address || null, phone: body.phone || null, currency: body.currency || 'PKR', taxRate: Number(body.taxRate ?? 0.05), taxInclusive: Boolean(body.taxInclusive ?? false) } })
  await auditLog(session, 'create', 'Branch', branch.id)
  return NextResponse.json({ branch }, { status: 201 })
}`,

  'src/app/api/branches/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.currency !== undefined) data.currency = String(body.currency)
  if (body?.taxRate !== undefined) data.taxRate = Number(body.taxRate)
  if (body?.taxInclusive !== undefined) data.taxInclusive = Boolean(body.taxInclusive)
  if (body?.isActive !== undefined) data.isActive = Boolean(body.isActive)
  const branch = await db.branch.update({ where: { id }, data })
  return NextResponse.json({ branch })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const count = await db.branch.count()
  if (count <= 1) return NextResponse.json({ error: 'Cannot delete the last branch.' }, { status: 400 })
  await db.branch.update({ where: { id }, data: { isActive: false } })
  return NextResponse.json({ ok: true })
}`,

  // Audit Log
  'src/app/api/audit-log/route.ts': `import { NextRequest, NextResponse } from 'next/server'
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
}`,

  // Backup
  'src/app/api/backup/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const [users, branches, employees, menuCategories, menuItems, modifierGroups, modifierOptions, diningTables, tableSections, reservations, customers, loyaltyTiers, customerFeedback, giftCards, customerTabs, orders, orderItems, orderItemModifiers, payments, tips, tipDistributions, inventoryItems, stockBatches, stockMovements, stockCounts, stockCountItems, wasteEntries, suppliers, supplierPerformance, purchaseOrders, purchaseOrderItems, vendors, vendorBills, vendorPayments, expenses, pettyCash, staffWages, assets, liabilities, dailyCash, attendance, shifts, salaryRecords, trainingModules, employeeTrainings, performanceReviews, tasks, taskTemplates, taskAssignments, checklistItems, chatChannels, chatMessages, sops, complianceLogs, cateringOrders, deliveryOrders, notifications, auditLogs, systemSettings, featureFlags, promotions, comboMeals, comboMealItems, printerStations, energyReadings] = await Promise.all([
    db.user.findMany(), db.branch.findMany(), db.employee.findMany(), db.menuCategory.findMany(), db.menuItem.findMany(), db.modifierGroup.findMany(), db.modifierOption.findMany(), db.diningTable.findMany(), db.tableSection.findMany(), db.reservation.findMany(), db.customer.findMany(), db.loyaltyTier.findMany(), db.customerFeedback.findMany(), db.giftCard.findMany(), db.customerTab.findMany(), db.order.findMany(), db.orderItem.findMany(), db.orderItemModifier.findMany(), db.payment.findMany(), db.tip.findMany(), db.tipDistribution.findMany(), db.inventoryItem.findMany(), db.stockBatch.findMany(), db.stockMovement.findMany(), db.stockCount.findMany(), db.stockCountItem.findMany(), db.wasteEntry.findMany(), db.supplier.findMany(), db.supplierPerformance.findMany(), db.purchaseOrder.findMany(), db.purchaseOrderItem.findMany(), db.vendor.findMany(), db.vendorBill.findMany(), db.vendorPayment.findMany(), db.expense.findMany(), db.pettyCash.findMany(), db.staffWage.findMany(), db.asset.findMany(), db.liability.findMany(), db.dailyCash.findMany(), db.attendance.findMany(), db.shift.findMany(), db.salaryRecord.findMany(), db.trainingModule.findMany(), db.employeeTraining.findMany(), db.performanceReview.findMany(), db.task.findMany(), db.taskTemplate.findMany(), db.taskAssignment.findMany(), db.checklistItem.findMany(), db.chatChannel.findMany(), db.chatMessage.findMany(), db.sOP.findMany(), db.complianceLog.findMany(), db.cateringOrder.findMany(), db.deliveryOrder.findMany(), db.notification.findMany(), db.auditLog.findMany(), db.systemSetting.findMany(), db.featureFlag.findMany(), db.promotion.findMany(), db.comboMeal.findMany(), db.comboMealItem.findMany(), db.printerStation.findMany(), db.energyReading.findMany(),
  ])
  return NextResponse.json({ backup: { users, branches, employees, menuCategories, menuItems, modifierGroups, modifierOptions, diningTables, tableSections, reservations, customers, loyaltyTiers, customerFeedback, giftCards, customerTabs, orders, orderItems, orderItemModifiers, payments, tips, tipDistributions, inventoryItems, stockBatches, stockMovements, stockCounts, stockCountItems, wasteEntries, suppliers, supplierPerformance, purchaseOrders, purchaseOrderItems, vendors, vendorBills, vendorPayments, expenses, pettyCash, staffWages, assets, liabilities, dailyCash, attendance, shifts, salaryRecords, trainingModules, employeeTrainings, performanceReviews, tasks, taskTemplates, taskAssignments, checklistItems, chatChannels, chatMessages, sops: sops, complianceLogs, cateringOrders, deliveryOrders, notifications, auditLogs, systemSettings, featureFlags, promotions, comboMeals, comboMealItems, printerStations, energyReadings }, exportedAt: new Date().toISOString() })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const b = body?.backup ?? body
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Invalid backup format.' }, { status: 400 })
  try {
    await db.$transaction(async (tx) => {
      // Restore in dependency order — upsert each entity
      const asStr = (v: unknown) => v ? String(v) : null
      const asNum = (v: unknown) => v ? Number(v) : 0
      const asDate = (v: unknown) => v ? new Date(v as string) : null
      const asBool = (v: unknown) => v === true || v === 'true'
      const asF = (v: unknown) => v ? Number(v) : 0

      for (const t of (b.systemSettings ?? []) as Array<Record<string, unknown>>) await tx.systemSetting.upsert({ where: { key: String(t.key) }, update: { value: String(t.value) }, create: { key: String(t.key), value: String(t.value) } })
      for (const t of (b.featureFlags ?? []) as Array<Record<string, unknown>>) await tx.featureFlag.upsert({ where: { key: String(t.key) }, update: { label: String(t.label), emoji: asStr(t.emoji), enabled: asBool(t.enabled), roles: String(t.roles), sortOrder: asNum(t.sortOrder) }, create: { key: String(t.key), label: String(t.label), emoji: asStr(t.emoji), enabled: asBool(t.enabled), roles: String(t.roles), sortOrder: asNum(t.sortOrder) } })
      for (const t of (b.branches ?? []) as Array<Record<string, unknown>>) await tx.branch.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), address: asStr(t.address), phone: asStr(t.phone), currency: String(t.currency ?? 'PKR'), taxRate: asF(t.taxRate), taxInclusive: asBool(t.taxInclusive), isActive: asBool(t.isActive) } })
      for (const t of (b.menuCategories ?? []) as Array<Record<string, unknown>>) await tx.menuCategory.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), emoji: asStr(t.emoji), sortOrder: asNum(t.sortOrder) } })
      for (const t of (b.menuItems ?? []) as Array<Record<string, unknown>>) await tx.menuItem.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), description: asStr(t.description), price: asNum(t.price), cost: asNum(t.cost), emoji: asStr(t.emoji), categoryId: String(t.categoryId), station: String(t.station ?? 'General'), isAvailable: asBool(t.isAvailable), sortOrder: asNum(t.sortOrder), isVegetarian: asBool(t.isVegetarian), isVegan: asBool(t.isVegan), spiceLevel: asNum(t.spiceLevel), allergens: asStr(t.allergens) } })
      for (const t of (b.diningTables ?? []) as Array<Record<string, unknown>>) await tx.diningTable.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), seats: asNum(t.seats), status: String(t.status ?? 'open'), x: asNum(t.x), y: asNum(t.y), width: asNum(t.width), height: asNum(t.height), shape: String(t.shape ?? 'rect') } })
      for (const t of (b.customers ?? []) as Array<Record<string, unknown>>) await tx.customer.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), type: String(t.type ?? 'dine_in'), loyaltyPoints: asNum(t.loyaltyPoints), loyaltyTier: String(t.loyaltyTier ?? 'bronze'), birthday: asDate(t.birthday), anniversary: asDate(t.anniversary), notes: asStr(t.notes) } })
      for (const t of (b.inventoryItems ?? []) as Array<Record<string, unknown>>) await tx.inventoryItem.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), unit: String(t.unit), quantity: asF(t.quantity), minQuantity: asF(t.minQuantity), maxQuantity: asF(t.maxQuantity), reorderQty: asF(t.reorderQty), costPerUnit: asNum(t.costPerUnit), category: asStr(t.category) } })
      for (const t of (b.suppliers ?? []) as Array<Record<string, unknown>>) await tx.supplier.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), notes: asStr(t.notes) } })
      for (const t of (b.vendors ?? []) as Array<Record<string, unknown>>) await tx.vendor.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), phone: asStr(t.phone), email: asStr(t.email), address: asStr(t.address), taxId: asStr(t.taxId), notes: asStr(t.notes), balance: asNum(t.balance) } })
      for (const t of (b.assets ?? []) as Array<Record<string, unknown>>) await tx.asset.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), type: String(t.type), value: asNum(t.value), currentValue: asNum(t.currentValue), depreciationRate: asF(t.depreciationRate), notes: asStr(t.notes), purchaseDate: asDate(t.purchaseDate) } })
      for (const t of (b.liabilities ?? []) as Array<Record<string, unknown>>) await tx.liability.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), type: String(t.type), amount: asNum(t.amount), paid: asNum(t.paid), notes: asStr(t.notes), dueDate: asDate(t.dueDate) } })
      for (const t of (b.loyaltyTiers ?? []) as Array<Record<string, unknown>>) await tx.loyaltyTier.upsert({ where: { id: String(t.id) }, update: { name: String(t.name) }, create: { id: String(t.id), name: String(t.name), minPoints: asNum(t.minPoints), pointEarnRate: asF(t.pointEarnRate), redeemRate: asF(t.redeemRate), perkDescription: asStr(t.perkDescription), color: String(t.color ?? '#92400e') } })
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Restore failed:', err)
    return NextResponse.json({ error: 'Restore failed. Check backup format.' }, { status: 500 })
  }
}`,

  // Compliance Logs
  'src/app/api/compliance-logs/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type')
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (type && type !== 'all') where.type = type
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.scheduledAt = r }
  const logs = await db.complianceLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
  return NextResponse.json({ logs })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const log = await db.complianceLog.create({ data: { type: String(body.type), title: String(body.title), description: body.description || null, scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null, notes: body.notes || null } })
  await auditLog(session, 'create', 'ComplianceLog', log.id)
  return NextResponse.json({ log }, { status: 201 })
}`,

  'src/app/api/compliance-logs/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) { data.status = String(body.status); if (body.status === 'completed') { data.completedAt = new Date(); data.completedBy = session.userId } }
  if (body?.notes !== undefined) data.notes = body.notes || null
  const log = await db.complianceLog.update({ where: { id }, data })
  return NextResponse.json({ log })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.complianceLog.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Catering
  'src/app/api/catering/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  const catering = await db.cateringOrder.findMany({ where, orderBy: { eventDate: 'desc' }, take: 200 })
  return NextResponse.json({ catering })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const order = await db.cateringOrder.create({ data: { customerName: String(body.customerName), customerPhone: body.customerPhone || null, customerId: body.customerId || null, eventDate: new Date(body.eventDate), eventLocation: body.eventLocation || null, guestCount: Number(body.guestCount), menuSummary: String(body.menuSummary), totalAmount: Math.round(Number(body.totalAmount)), advancePaid: Math.round(Number(body.advancePaid ?? 0)), notes: body.notes || null, createdBy: session.userId } })
  await auditLog(session, 'create', 'CateringOrder', order.id)
  return NextResponse.json({ order }, { status: 201 })
}`,

  'src/app/api/catering/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.status) data.status = String(body.status)
  if (body?.advancePaid !== undefined) data.advancePaid = Math.round(Number(body.advancePaid))
  if (body?.notes !== undefined) data.notes = body.notes || null
  const order = await db.cateringOrder.update({ where: { id }, data })
  return NextResponse.json({ order })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.cateringOrder.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Delivery
  'src/app/api/delivery/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const driverId = searchParams.get('driverId')
  const where: Record<string, unknown> = {}
  if (status && status !== 'all') where.status = status
  if (driverId) where.driverId = driverId
  const deliveries = await db.deliveryOrder.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
  return NextResponse.json({ deliveries })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const body = await req.json()
  const order = await db.deliveryOrder.create({ data: { orderId: body.orderId || null, customerName: String(body.customerName), customerPhone: String(body.customerPhone), address: String(body.address), codAmount: Math.round(Number(body.codAmount ?? 0)), deliveryFee: Math.round(Number(body.deliveryFee ?? 0)), notes: body.notes || null } })
  await auditLog(session, 'create', 'DeliveryOrder', order.id)
  return NextResponse.json({ order }, { status: 201 })
}`,

  'src/app/api/delivery/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.driverId !== undefined) { data.driverId = body.driverId || null; if (body.driverId) data.assignedAt = new Date() }
  if (body?.status) { data.status = String(body.status); if (body.status === 'picked_up') data.pickedUpAt = new Date(); if (body.status === 'delivered') data.deliveredAt = new Date() }
  if (body?.codCollected !== undefined) data.codCollected = Boolean(body.codCollected)
  if (body?.notes !== undefined) data.notes = body.notes || null
  const order = await db.deliveryOrder.update({ where: { id }, data })
  return NextResponse.json({ order })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.deliveryOrder.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Task Templates
  'src/app/api/task-templates/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const templates = await db.taskTemplate.findMany({ orderBy: { title: 'asc' } })
  return NextResponse.json({ templates })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const template = await db.taskTemplate.create({ data: { title: String(body.title), description: body.description || null, type: String(body.type ?? 'task'), priority: String(body.priority ?? 'normal'), planType: String(body.planType ?? 'today'), checklistItems: body.checklistItems ? JSON.stringify(body.checklistItems) : null } })
  await auditLog(session, 'create', 'TaskTemplate', template.id)
  return NextResponse.json({ template }, { status: 201 })
}`,

  'src/app/api/task-templates/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.description !== undefined) data.description = body.description || null
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.priority !== undefined) data.priority = String(body.priority)
  if (body?.planType !== undefined) data.planType = String(body.planType)
  if (body?.checklistItems !== undefined) data.checklistItems = body.checklistItems ? JSON.stringify(body.checklistItems) : null
  const template = await db.taskTemplate.update({ where: { id }, data })
  return NextResponse.json({ template })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.taskTemplate.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Petty Cash
  'src/app/api/finance/petty-cash/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const entries = await db.pettyCash.findMany({ orderBy: { date: 'desc' }, take: 200 })
  const balance = entries.reduce((s, e) => s + (e.type === 'voucher' ? -e.amount : e.amount), 0)
  return NextResponse.json({ entries, balance })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const entry = await db.pettyCash.create({ data: { type: String(body.type), amount: Math.round(Number(body.amount)), description: body.description || null, voucherNo: body.voucherNo || null, receivedBy: body.receivedBy || null, createdBy: session.userId } })
  await auditLog(session, 'create', 'PettyCash', entry.id)
  return NextResponse.json({ entry }, { status: 201 })
}`,

  // Tip Distributions
  'src/app/api/finance/tip-distributions/route.ts': `import { NextRequest, NextResponse } from 'next/server'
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
}`,

  'src/app/api/finance/tip-distributions/[id]/pay/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const result = await db.tipDistribution.updateMany({ where: { id, paidOut: false }, data: { paidOut: true, paidAt: new Date() } })
  if (result.count === 0) return NextResponse.json({ error: 'Already paid out.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}`,

  // Menu Modifiers
  'src/app/api/menu/items/[id]/modifiers/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const groups = await db.modifierGroup.findMany({ where: { menuItemId: id }, include: { options: true }, orderBy: { sortOrder: 'asc' } })
  return NextResponse.json({ groups })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  if (body?.groupId && body?.optionName) {
    // Add option to existing group
    const opt = await db.modifierOption.create({ data: { groupId: String(body.groupId), name: String(body.optionName), priceDelta: Math.round(Number(body.priceDelta ?? 0)), isDefault: Boolean(body.isDefault ?? false) } })
    return NextResponse.json({ option: opt }, { status: 201 })
  }
  // Create new group
  const group = await db.modifierGroup.create({ data: { menuItemId: id, name: String(body.name), required: Boolean(body.required ?? false), multiple: Boolean(body.multiple ?? false), sortOrder: Number(body.sortOrder ?? 0) } })
  await auditLog(session, 'create', 'ModifierGroup', group.id)
  return NextResponse.json({ group }, { status: 201 })
}`,

  'src/app/api/menu/items/[id]/modifiers/[groupId]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; groupId: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { groupId } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.required !== undefined) data.required = Boolean(body.required)
  if (body?.multiple !== undefined) data.multiple = Boolean(body.multiple)
  if (body?.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder)
  const group = await db.modifierGroup.update({ where: { id: groupId }, data })
  return NextResponse.json({ group })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; groupId: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { groupId } = await params
  await db.modifierGroup.delete({ where: { id: groupId } })
  return NextResponse.json({ ok: true })
}`,

  // Promotions
  'src/app/api/promotions/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const promotions = await db.promotion.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ promotions })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const promo = await db.promotion.create({ data: { name: String(body.name), type: String(body.type ?? 'happy_hour'), status: 'active', discountType: String(body.discountType ?? 'percentage'), discountValue: Number(body.discountValue ?? 0), startDate: body.startDate ? new Date(body.startDate) : null, endDate: body.endDate ? new Date(body.endDate) : null, dayOfWeek: body.dayOfWeek ?? null, startTime: body.startTime || null, endTime: body.endTime || null, code: body.code || null, minOrder: Math.round(Number(body.minOrder ?? 0)), maxUses: Number(body.maxUses ?? 0) } })
  return NextResponse.json({ promo }, { status: 201 })
}`,

  'src/app/api/promotions/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.status !== undefined) data.status = String(body.status)
  if (body?.discountType !== undefined) data.discountType = String(body.discountType)
  if (body?.discountValue !== undefined) data.discountValue = Number(body.discountValue)
  if (body?.startTime !== undefined) data.startTime = body.startTime || null
  if (body?.endTime !== undefined) data.endTime = body.endTime || null
  if (body?.dayOfWeek !== undefined) data.dayOfWeek = body.dayOfWeek
  const promo = await db.promotion.update({ where: { id }, data })
  return NextResponse.json({ promo })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.promotion.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Printer Stations
  'src/app/api/printer-stations/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const stations = await db.printerStation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } })
  return NextResponse.json({ stations })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const station = await db.printerStation.create({ data: { name: String(body.name), ipAddress: body.ipAddress || null, port: Number(body.port ?? 9100), paperSize: String(body.paperSize ?? '80mm'), type: String(body.type ?? 'receipt'), stations: body.stations ? JSON.stringify(body.stations) : null, isActive: true } })
  return NextResponse.json({ station }, { status: 201 })
}`,

  'src/app/api/printer-stations/[id]/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.ipAddress !== undefined) data.ipAddress = body.ipAddress || null
  if (body?.port !== undefined) data.port = Number(body.port)
  if (body?.paperSize !== undefined) data.paperSize = String(body.paperSize)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.stations !== undefined) data.stations = body.stations ? JSON.stringify(body.stations) : null
  if (body?.isActive !== undefined) data.isActive = Boolean(body.isActive)
  const station = await db.printerStation.update({ where: { id }, data })
  return NextResponse.json({ station })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.printerStation.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}`,

  // Energy Readings
  'src/app/api/energy-readings/route.ts': `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  if (!canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const where: Record<string, unknown> = {}
  if (from || to) { const r: Record<string, Date> = {}; if (from) r.gte = new Date(from); if (to) r.lte = new Date(to); where.readingDate = r }
  const readings = await db.energyReading.findMany({ where, orderBy: { readingDate: 'desc' }, take: 200 })
  return NextResponse.json({ readings })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const reading = await db.energyReading.create({ data: { readingDate: body.readingDate ? new Date(body.readingDate) : new Date(), kwh: Number(body.kwh), cost: Math.round(Number(body.cost)), meterReading: body.meterReading ? Number(body.meterReading) : null, notes: body.notes || null, createdBy: session.userId } })
  return NextResponse.json({ reading }, { status: 201 })
}`,
}

for (const [path, content] of Object.entries(routes)) {
  mkdirSync(path.split('/').slice(0, -1).join('/'), { recursive: true })
  writeFileSync(path, content)
  console.log('✓', path)
}
console.log('Done!')
