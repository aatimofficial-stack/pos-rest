import { NextRequest, NextResponse } from 'next/server'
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
}