import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const employees = await db.employee.findMany({
    where: { deletedAt: null },
    include: {
      attendance: { orderBy: { date: 'desc' }, take: 60 },
      shifts: { orderBy: { date: 'desc' }, take: 30 },
      salaries: { orderBy: { month: 'desc' }, take: 12 },
      trainings: { include: { training: true } },
      reviews: { orderBy: { createdAt: 'desc' }, take: 10 },
      expenses: { orderBy: { date: 'desc' }, take: 30 },
      tasks: { include: { task: true }, orderBy: { completedAt: 'desc' }, take: 30 },
      wages: { orderBy: { date: 'desc' }, take: 50 },
      tipDistributions: { orderBy: { paidAt: 'desc' }, take: 50 },
    },
  })

  return NextResponse.json({
    employees: employees.map((e) => {
      // Attendance stats
      const present = e.attendance.filter((a) => a.status === 'present').length
      const absent = e.attendance.filter((a) => a.status === 'absent').length
      const leave = e.attendance.filter((a) => a.status === 'leave').length
      const halfDay = e.attendance.filter((a) => a.status === 'half_day').length

      // Tasks performed
      const tasksDone = e.tasks.filter((t) => t.status === 'done').length

      // Trainings attended
      const trainingsAttended = e.trainings.filter((t) => t.status === 'completed').length

      // Last review rating
      const lastReview = e.reviews[0]

      return {
        id: e.id,
        userId: e.userId,
        name: e.name,
        phone: e.phone,
        email: e.email,
        role: e.role,
        salary: e.salary,
        dailyWage: e.dailyWage,
        paymentType: e.paymentType,
        hireDate: e.hireDate.toISOString(),
        status: e.status,
        address: e.address,
        cnic: e.cnic,
        dateOfBirth: e.dateOfBirth?.toISOString() ?? null,
        gender: e.gender,
        emergencyContact: e.emergencyContact,
        emergencyContactName: e.emergencyContactName,
        bankAccount: e.bankAccount,
        taxId: e.taxId,
        terminationDate: e.terminationDate?.toISOString() ?? null,
        terminationReason: e.terminationReason,
        featureAccess: e.featureAccess,
        responsibilities: e.responsibilities,
        sectionId: e.sectionId,
        stats: {
          present,
          absent,
          leave,
          halfDay,
          tasksDone,
          trainingsAttended,
          lastReviewRating: lastReview?.rating ?? null,
          lastReviewPeriod: lastReview?.period ?? null,
        },
        attendance: e.attendance.map((a) => ({
          id: a.id,
          date: a.date.toISOString(),
          status: a.status,
          checkIn: a.checkIn?.toISOString(),
          checkOut: a.checkOut?.toISOString(),
          lateMinutes: a.lateMinutes,
          overtimeHours: a.overtimeHours,
          breakMinutes: a.breakMinutes,
          notes: a.notes,
        })),
        shifts: e.shifts.map((s) => ({
          id: s.id,
          date: s.date.toISOString(),
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          role: s.role,
          notes: s.notes,
        })),
        salaries: e.salaries.map((s) => ({
          id: s.id,
          month: s.month,
          basic: s.basic,
          bonus: s.bonus,
          deductions: s.deductions,
          overtime: s.overtime,
          taxWithheld: s.taxWithheld,
          tipsAllocated: s.tipsAllocated,
          net: s.net,
          status: s.status,
          paidAt: s.paidAt?.toISOString(),
        })),
        trainings: e.trainings.map((t) => ({
          id: t.id,
          trainingId: t.trainingId,
          title: t.training.title,
          category: t.training.category,
          content: t.training.content,
          videoUrl: t.training.videoUrl,
          status: t.status,
          assignedAt: t.assignedAt.toISOString(),
          completedAt: t.completedAt?.toISOString(),
          acknowledgedAt: t.acknowledgedAt?.toISOString(),
        })),
        reviews: e.reviews.map((r) => ({
          id: r.id,
          period: r.period,
          rating: r.rating,
          strengths: r.strengths,
          improvements: r.improvements,
          goals: r.goals,
          createdAt: r.createdAt.toISOString(),
        })),
        staffExpenses: e.expenses.map((ex) => ({
          id: ex.id,
          amount: ex.amount,
          category: ex.category,
          note: ex.note,
          date: ex.date.toISOString(),
        })),
        wages: e.wages.map((w) => ({
          id: w.id,
          amount: w.amount,
          date: w.date.toISOString(),
          note: w.note,
          period: w.period,
          paymentMethod: w.paymentMethod,
        })),
        tipDistributions: e.tipDistributions.map((td) => ({
          id: td.id,
          tipId: td.tipId,
          amount: td.amount,
          sharePercent: td.sharePercent,
          paidOut: td.paidOut,
          paidAt: td.paidAt?.toISOString() ?? null,
        })),
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add staff.' }, { status: 403 })
  }

  const body = await req.json()
  const name = String(body?.name ?? '').trim()
  const phone = body?.phone ? String(body.phone) : null
  const email = body?.email ? String(body.email) : null
  const role = String(body?.role ?? 'staff')
  const salary = Number(body?.salary ?? 0)
  const dailyWage = Number(body?.dailyWage ?? 0)
  const paymentType = String(body?.paymentType ?? 'monthly') // monthly | daily
  const address = body?.address ? String(body.address) : null
  const cnic = body?.cnic ? String(body.cnic) : null
  const emergencyContact = body?.emergencyContact ? String(body.emergencyContact) : null
  const hireDate = body?.hireDate ? new Date(body.hireDate) : new Date()

  if (!name) {
    return NextResponse.json({ error: 'Please enter staff name.' }, { status: 400 })
  }

  const employee = await db.employee.create({
    data: { name, phone, email, role, salary, dailyWage, paymentType, address, cnic, emergencyContact, hireDate },
  })

  return NextResponse.json({ employee }, { status: 201 })
}
