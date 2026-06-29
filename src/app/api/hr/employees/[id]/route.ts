import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can update staff.' }, { status: 403 })
  }

  const { id } = await params
  const body = await req.json()
  const action = String(body?.action ?? '')

  if (action === 'attendance') {
    const date = body?.date ? new Date(body.date) : new Date()
    const status = String(body?.status ?? 'present')
    const checkIn = body?.checkIn ? new Date(body.checkIn) : null
    const checkOut = body?.checkOut ? new Date(body.checkOut) : null
    const notes = body?.notes ? String(body.notes) : null
    const lateMinutes = body?.lateMinutes !== undefined ? Number(body.lateMinutes) : 0
    const overtimeHours = body?.overtimeHours !== undefined ? Number(body.overtimeHours) : 0
    const breakMinutes = body?.breakMinutes !== undefined ? Number(body.breakMinutes) : 0

    // Upsert — unique constraint on (employeeId, date)
    const existing = await db.attendance.findFirst({ where: { employeeId: id, date } })
    let attendance
    if (existing) {
      attendance = await db.attendance.update({
        where: { id: existing.id },
        data: { status, checkIn, checkOut, notes, lateMinutes, overtimeHours, breakMinutes },
      })
    } else {
      attendance = await db.attendance.create({
        data: { employeeId: id, date, status, checkIn, checkOut, notes, lateMinutes, overtimeHours, breakMinutes },
      })
    }
    return NextResponse.json({ attendance })
  }

  if (action === 'shift') {
    const date = body?.date ? new Date(body.date) : new Date()
    const startTime = body?.startTime ? new Date(body.startTime) : new Date()
    const endTime = body?.endTime ? new Date(body.endTime) : new Date()
    const shiftRole = body?.role ? String(body.role) : null
    const notes = body?.notes ? String(body.notes) : null

    const shift = await db.shift.create({
      data: { employeeId: id, date, startTime, endTime, role: shiftRole, notes },
    })
    return NextResponse.json({ shift })
  }

  if (action === 'review') {
    const period = String(body?.period ?? '')
    const rating = Number(body?.rating ?? 3)
    const strengths = body?.strengths ? String(body.strengths) : null
    const improvements = body?.improvements ? String(body.improvements) : null
    const goals = body?.goals ? String(body.goals) : null

    const review = await db.performanceReview.create({
      data: { employeeId: id, period, rating, strengths, improvements, goals, reviewer: session.userId },
    })
    return NextResponse.json({ review })
  }

  if (action === 'assign-training') {
    const trainingId = String(body?.trainingId ?? '')
    if (!trainingId) return NextResponse.json({ error: 'Missing training id.' }, { status: 400 })
    const assignment = await db.employeeTraining.create({
      data: { employeeId: id, trainingId },
    })
    return NextResponse.json({ assignment })
  }

  if (action === 'acknowledge-training') {
    const assignmentId = String(body?.assignmentId ?? '')
    if (!assignmentId) return NextResponse.json({ error: 'Missing assignment id.' }, { status: 400 })
    const updated = await db.employeeTraining.update({
      where: { id: assignmentId },
      data: { acknowledgedAt: new Date(), status: 'completed', completedAt: new Date() },
    })
    return NextResponse.json({ assignment: updated })
  }

  if (action === 'complete-training') {
    const assignmentId = String(body?.assignmentId ?? '')
    await db.employeeTraining.update({
      where: { id: assignmentId },
      data: { status: 'completed', completedAt: new Date() },
    })
    return NextResponse.json({ ok: true })
  }

  if (action === 'pay-wage') {
    const amount = Number(body?.amount ?? 0)
    const period = String(body?.period ?? 'daily')
    const note = body?.note ? String(body.note) : null
    const paymentMethod = body?.paymentMethod ? String(body.paymentMethod) : 'cash'
    if (amount <= 0) {
      return NextResponse.json({ error: 'Enter an amount > 0.' }, { status: 400 })
    }
    const wage = await db.staffWage.create({
      data: { employeeId: id, amount, period, note, paymentMethod, createdBy: session.userId },
    })
    return NextResponse.json({ wage })
  }

  if (action === 'feature-access') {
    const featureAccess = body?.featureAccess !== undefined ? String(body.featureAccess) : null
    const updated = await db.employee.update({
      where: { id },
      data: { featureAccess },
    })
    return NextResponse.json({ employee: updated })
  }

  // Default: update employee (extended profile fields)
  const data: Record<string, unknown> = {}
  if (body?.name !== undefined) data.name = String(body.name)
  if (body?.phone !== undefined) data.phone = body.phone ? String(body.phone) : null
  if (body?.email !== undefined) data.email = body.email ? String(body.email) : null
  if (body?.role !== undefined) data.role = String(body.role)
  if (body?.salary !== undefined) data.salary = Number(body.salary)
  if (body?.dailyWage !== undefined) data.dailyWage = Number(body.dailyWage)
  if (body?.paymentType !== undefined) data.paymentType = String(body.paymentType)
  if (body?.status !== undefined) data.status = String(body.status)
  if (body?.address !== undefined) data.address = body.address ? String(body.address) : null
  if (body?.cnic !== undefined) data.cnic = body.cnic ? String(body.cnic) : null
  if (body?.emergencyContact !== undefined) data.emergencyContact = body.emergencyContact ? String(body.emergencyContact) : null
  if (body?.emergencyContactName !== undefined) data.emergencyContactName = body.emergencyContactName ? String(body.emergencyContactName) : null
  if (body?.dateOfBirth !== undefined) data.dateOfBirth = body.dateOfBirth ? new Date(body.dateOfBirth) : null
  if (body?.gender !== undefined) data.gender = body.gender ? String(body.gender) : null
  if (body?.bankAccount !== undefined) data.bankAccount = body.bankAccount ? String(body.bankAccount) : null
  if (body?.taxId !== undefined) data.taxId = body.taxId ? String(body.taxId) : null
  if (body?.terminationDate !== undefined) data.terminationDate = body.terminationDate ? new Date(body.terminationDate) : null
  if (body?.terminationReason !== undefined) data.terminationReason = body.terminationReason ? String(body.terminationReason) : null
  if (body?.responsibilities !== undefined) data.responsibilities = body.responsibilities ? String(body.responsibilities) : null
  if (body?.featureAccess !== undefined) data.featureAccess = body.featureAccess ? String(body.featureAccess) : null
  if (body?.hireDate !== undefined) data.hireDate = body.hireDate ? new Date(body.hireDate) : undefined

  const updated = await db.employee.update({ where: { id }, data })
  return NextResponse.json({ employee: updated })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }
  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can delete staff.' }, { status: 403 })
  }
  const { id } = await params
  // Null out userId (login disabled via onDelete: SetNull) and mark deleted
  await db.employee.update({
    where: { id },
    data: {
      userId: null,
      status: 'terminated',
      terminationDate: new Date(),
      terminationReason: 'Staff record deleted — login disabled.',
      deletedAt: new Date(),
    },
  })
  return NextResponse.json({ ok: true })
}
