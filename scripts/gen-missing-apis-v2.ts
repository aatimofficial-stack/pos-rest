import { writeFileSync, mkdirSync } from 'fs'

const routes: Array<{ path: string; code: string }> = [
  { path: 'src/app/api/sops/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const sops = await db.sOP.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ sops })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const sop = await db.sOP.create({ data: { title: String(body.title), category: String(body.category ?? 'General'), content: String(body.content), steps: body.steps ? JSON.stringify(body.steps) : null, priority: String(body.priority ?? 'normal'), assignedRoles: body.assignedRoles ? JSON.stringify(body.assignedRoles) : null, createdBy: session.userId } })
  await auditLog(session, 'create', 'SOP', sop.id)
  return NextResponse.json({ sop }, { status: 201 })
}` },

  { path: 'src/app/api/sops/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.category !== undefined) data.category = String(body.category)
  if (body?.content !== undefined) data.content = String(body.content)
  if (body?.steps !== undefined) data.steps = body.steps ? JSON.stringify(body.steps) : null
  if (body?.priority !== undefined) data.priority = String(body.priority)
  if (body?.assignedRoles !== undefined) data.assignedRoles = body.assignedRoles ? JSON.stringify(body.assignedRoles) : null
  const sop = await db.sOP.update({ where: { id }, data })
  await auditLog(session, 'update', 'SOP', id)
  return NextResponse.json({ sop })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.sOP.delete({ where: { id } })
  await auditLog(session, 'delete', 'SOP', id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/settings/clear-data/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import bcrypt from 'bcryptjs'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const password = String(body?.password ?? '')
  if (!password) return NextResponse.json({ error: 'Password required.' }, { status: 400 })
  const user = await db.user.findFirst({ where: { id: session.userId, role: 'owner' } })
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return NextResponse.json({ error: 'Wrong password.' }, { status: 403 })
  await db.$transaction([
    db.checklistItem.deleteMany(), db.taskAssignment.deleteMany(), db.task.deleteMany(),
    db.chatMessage.deleteMany(), db.chatChannel.deleteMany(), db.sOP.deleteMany(),
    db.stockCountItem.deleteMany(), db.stockCount.deleteMany(), db.wasteEntry.deleteMany(),
    db.stockMovement.deleteMany(), db.stockBatch.deleteMany(),
    db.purchaseOrderItem.deleteMany(), db.purchaseOrder.deleteMany(),
    db.vendorPayment.deleteMany(), db.vendorBill.deleteMany(), db.vendor.deleteMany(),
    db.supplierPerformance.deleteMany(), db.supplier.deleteMany(),
    db.staffWage.deleteMany(), db.salaryRecord.deleteMany(),
    db.performanceReview.deleteMany(), db.employeeTraining.deleteMany(), db.trainingModule.deleteMany(),
    db.attendance.deleteMany(), db.shift.deleteMany(),
    db.recipeIngredient.deleteMany(), db.recipe.deleteMany(),
    db.orderItemModifier.deleteMany(), db.orderItem.deleteMany(), db.payment.deleteMany(),
    db.tipDistribution.deleteMany(), db.tip.deleteMany(), db.order.deleteMany(),
    db.customerTab.deleteMany(), db.customerFeedback.deleteMany(), db.giftCard.deleteMany(), db.customer.deleteMany(),
    db.dailyCash.deleteMany(), db.expense.deleteMany(), db.pettyCash.deleteMany(),
    db.liability.deleteMany(), db.asset.deleteMany(), db.inventoryItem.deleteMany(),
    db.menuItem.deleteMany(), db.menuCategory.deleteMany(),
    db.reservation.deleteMany(), db.complianceLog.deleteMany(), db.cateringOrder.deleteMany(), db.deliveryOrder.deleteMany(),
    db.notification.deleteMany(), db.energyReading.deleteMany(),
    db.employee.updateMany({ data: { featureAccess: null, responsibilities: null, userId: null } }),
  ])
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/suppliers/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const supplier = await db.supplier.update({ where: { id }, data })
  return NextResponse.json({ supplier })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const poCount = await db.purchaseOrder.count({ where: { supplierId: id } })
  if (poCount > 0) return NextResponse.json({ error: 'Has ' + poCount + ' PO(s).' }, { status: 400 })
  await db.supplier.update({ where: { id }, data: { deletedAt: new Date() } })
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/finance/vendors/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone || null
  if (body?.email !== undefined) data.email = body.email || null
  if (body?.address !== undefined) data.address = body.address || null
  if (body?.taxId !== undefined) data.taxId = body.taxId || null
  if (body?.balance !== undefined) data.balance = Math.round(Number(body.balance))
  const vendor = await db.vendor.update({ where: { id }, data })
  await auditLog(session, 'update', 'Vendor', id)
  return NextResponse.json({ vendor })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.vendor.update({ where: { id }, data: { deletedAt: new Date() } })
  await auditLog(session, 'delete', 'Vendor', id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/finance/vendor-bills/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.number !== undefined) data.number = String(body.number)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  if (body?.notes !== undefined) data.notes = body.notes || null
  const bill = await db.vendorBill.update({ where: { id }, data })
  await auditLog(session, 'update', 'VendorBill', id)
  return NextResponse.json({ bill })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const bill = await db.vendorBill.findUnique({ where: { id } })
  if (!bill) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  await db.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: bill.vendorId }, data: { balance: { decrement: bill.amount - bill.paid } } })
    await tx.vendorBill.delete({ where: { id } })
  })
  await auditLog(session, 'delete', 'VendorBill', id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/finance/vendor-payments/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  const payment = await db.vendorPayment.findUnique({ where: { id } })
  if (!payment) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  await db.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: payment.vendorId }, data: { balance: { increment: payment.amount } } })
    if (payment.billId) {
      const bill = await tx.vendorBill.findUnique({ where: { id: payment.billId } })
      if (bill) {
        const newPaid = Math.max(0, bill.paid - payment.amount)
        const status = newPaid <= 0 ? 'unpaid' : newPaid < bill.amount ? 'partial' : 'unpaid'
        await tx.vendorBill.update({ where: { id: payment.billId }, data: { paid: newPaid, status } })
      }
    }
    await tx.vendorPayment.delete({ where: { id } })
  })
  await auditLog(session, 'delete', 'VendorPayment', id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/finance/assets/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.value !== undefined) data.value = Math.round(Number(body.value))
  if (body?.currentValue !== undefined) data.currentValue = Math.round(Number(body.currentValue))
  if (body?.depreciationRate !== undefined) data.depreciationRate = Number(body.depreciationRate)
  const asset = await db.asset.update({ where: { id }, data })
  return NextResponse.json({ asset })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.asset.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/finance/liabilities/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.type !== undefined) data.type = String(body.type)
  if (body?.amount !== undefined) data.amount = Math.round(Number(body.amount))
  if (body?.paid !== undefined) data.paid = Math.round(Number(body.paid))
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null
  const liability = await db.liability.update({ where: { id }, data })
  return NextResponse.json({ liability })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const { id } = await params
  await db.liability.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/inventory/items/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const recipeCount = await db.recipeIngredient.count({ where: { inventoryItemId: id } })
  if (recipeCount > 0) return NextResponse.json({ error: 'Used in ' + recipeCount + ' recipe(s).' }, { status: 400 })
  await db.inventoryItem.update({ where: { id }, data: { deletedAt: new Date() } })
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/inventory/stock-count/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const counts: Array<{ itemId: string; countedQty: number }> = Array.isArray(body?.counts) ? body.counts : []
  const complete = Boolean(body?.complete)
  await db.$transaction(async (tx) => {
    for (const c of counts) { await tx.stockCountItem.updateMany({ where: { countId: id, itemId: c.itemId }, data: { countedQty: c.countedQty } }) }
    const items = await tx.stockCountItem.findMany({ where: { countId: id } })
    for (const item of items) { if (item.countedQty !== null) { await tx.stockCountItem.update({ where: { id: item.id }, data: { variance: item.countedQty - item.systemQty } }) } }
    if (complete) {
      for (const item of items) {
        if (item.countedQty !== null) {
          const inv = await tx.inventoryItem.findUnique({ where: { id: item.itemId } })
          if (inv) {
            const diff = item.countedQty - inv.quantity
            if (diff !== 0) {
              await tx.inventoryItem.update({ where: { id: item.itemId }, data: { quantity: item.countedQty } })
              await tx.stockMovement.create({ data: { itemId: item.itemId, type: 'adjustment', quantity: diff, reason: 'Stock count adjustment', refType: 'StockCount', refId: id, createdBy: session.userId } })
            }
          }
        }
      }
      await tx.stockCount.update({ where: { id }, data: { status: 'completed', completedAt: new Date() } })
    }
  })
  const updated = await db.stockCount.findUnique({ where: { id }, include: { items: { include: { item: true } } } })
  return NextResponse.json({ count: updated })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.stockCount.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/hr/employees/[id]/credentials/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, isOwner, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

const ALLOWED_ROLES = ['owner', 'manager', 'cashier', 'cook', 'waiter', 'cleaner', 'delivery_boy']

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  const role = String(body?.role ?? 'staff')
  if (!username) return NextResponse.json({ error: 'Enter username.' }, { status: 400 })
  if (!ALLOWED_ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
  if (role === 'owner' && !isOwner(session)) return NextResponse.json({ error: 'Only owner can create owner accounts.' }, { status: 403 })
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  const existing = await db.user.findUnique({ where: { username } })
  if (existing && existing.id !== employee.userId) return NextResponse.json({ error: 'Username taken.' }, { status: 400 })
  if (!employee.userId || password) { const v = validatePassword(password); if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 }) }
  const passwordHash = password ? bcrypt.hashSync(password, 10) : undefined
  if (employee.userId) { await db.user.update({ where: { id: employee.userId }, data: { username, ...(passwordHash ? { passwordHash, mustChangePassword: false } : {}), name: employee.name, role } }) }
  else { if (!passwordHash) return NextResponse.json({ error: 'Enter password for new login.' }, { status: 400 }); const newUser = await db.user.create({ data: { username, passwordHash, name: employee.name, role, mustChangePassword: true } }); await db.employee.update({ where: { id }, data: { userId: newUser.id } }) }
  await auditLog(session, 'update_credentials', 'Employee', id, undefined, { username, role })
  return NextResponse.json({ ok: true, username })
}` },

  { path: 'src/app/api/hr/employees/[id]/password/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage, validatePassword } from '@/lib/auth'
import bcrypt from 'bcryptjs'
import { auditLog } from '@/lib/audit'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  const newPassword = String(body?.newPassword ?? '')
  const currentPassword = body?.currentPassword ? String(body.currentPassword) : null
  const employee = await db.employee.findUnique({ where: { id } })
  if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 })
  if (!employee.userId) return NextResponse.json({ error: 'No login account.' }, { status: 400 })
  const user = await db.user.findUnique({ where: { id: employee.userId } })
  if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  const isSelf = session.userId === employee.userId
  const isManager = canManage(session)
  if (user.role === 'owner' && !isSelf) return NextResponse.json({ error: 'Only owner can reset own password.' }, { status: 403 })
  if (isSelf && !isManager) { if (!currentPassword) return NextResponse.json({ error: 'Enter current password.' }, { status: 400 }); if (!bcrypt.compareSync(currentPassword, user.passwordHash)) return NextResponse.json({ error: 'Current password incorrect.' }, { status: 400 }) }
  if (!isSelf && !isManager) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const v = validatePassword(newPassword)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const passwordHash = bcrypt.hashSync(newPassword, 10)
  await db.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } })
  await auditLog(session, 'change_password', 'User', user.id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/hr/trainings/[id]/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body?.title !== undefined) data.title = String(body.title)
  if (body?.description !== undefined) data.description = body.description || null
  if (body?.category !== undefined) data.category = body.category || null
  if (body?.duration !== undefined) data.duration = Number(body.duration) || null
  if (body?.mandatory !== undefined) data.mandatory = Boolean(body.mandatory)
  if (body?.content !== undefined) data.content = body.content || null
  if (body?.videoUrl !== undefined) data.videoUrl = body.videoUrl || null
  const training = await db.trainingModule.update({ where: { id }, data })
  await auditLog(session, 'update', 'TrainingModule', id)
  return NextResponse.json({ training })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const { id } = await params
  await db.trainingModule.delete({ where: { id } })
  await auditLog(session, 'delete', 'TrainingModule', id)
  return NextResponse.json({ ok: true })
}` },

  { path: 'src/app/api/chat/messages/[id]/read/route.ts', code: `import { NextRequest, NextResponse } from 'next/server'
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
}` },
]

for (const { path, code } of routes) {
  mkdirSync(path.split('/').slice(0, -1).join('/'), { recursive: true })
  writeFileSync(path, code)
  console.log('✓', path)
}
console.log('Done!')
