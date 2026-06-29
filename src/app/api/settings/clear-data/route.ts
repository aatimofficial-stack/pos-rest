import { NextRequest, NextResponse } from 'next/server'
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
}