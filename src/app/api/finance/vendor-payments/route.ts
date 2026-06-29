import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const payments = await db.vendorPayment.findMany({
    orderBy: { createdAt: 'desc' },
    include: { vendor: true, bill: true },
    take: 200,
  })

  return NextResponse.json({ payments })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can record payments.' }, { status: 403 })
  }

  const body = await req.json()
  const vendorId = String(body?.vendorId ?? '')
  const billId = body?.billId ? String(body.billId) : null
  const amount = Number(body?.amount ?? 0)
  const method = String(body?.method ?? 'cash')
  const note = body?.note ? String(body.note) : null

  if (!vendorId || amount <= 0) {
    return NextResponse.json({ error: 'Please pick a vendor and enter an amount.' }, { status: 400 })
  }

  await db.$transaction(async (tx) => {
    await tx.vendorPayment.create({ data: { vendorId, billId, amount, method, note, createdBy: session.userId } })

    // Reduce vendor balance
    await tx.vendor.update({
      where: { id: vendorId },
      data: { balance: { decrement: amount } },
    })

    // Update bill if linked
    if (billId) {
      const bill = await tx.vendorBill.findUnique({ where: { id: billId } })
      if (bill) {
        const newPaid = bill.paid + amount
        const status = newPaid >= bill.amount ? 'paid' : 'partial'
        await tx.vendorBill.update({
          where: { id: billId },
          data: { paid: newPaid, status },
        })
      }
    }
  })

  return NextResponse.json({ ok: true })
}
