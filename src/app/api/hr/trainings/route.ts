import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const trainings = await db.trainingModule.findMany({
    orderBy: { title: 'asc' },
    include: { assignments: { include: { employee: true } } },
  })

  return NextResponse.json({
    trainings: trainings.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      category: t.category,
      duration: t.duration,
      mandatory: t.mandatory,
      assigned: t.assignments.length,
      completed: t.assignments.filter((a) => a.status === 'completed').length,
      inProgress: t.assignments.filter((a) => a.status === 'in_progress').length,
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add trainings.' }, { status: 403 })
  }

  const body = await req.json()
  const title = String(body?.title ?? '').trim()
  const description = body?.description ? String(body.description) : null
  const category = body?.category ? String(body.category) : null
  const duration = body?.duration ? Number(body.duration) : null
  const mandatory = Boolean(body?.mandatory ?? false)
  const assignTo: string[] = Array.isArray(body?.assignTo) ? body.assignTo : []

  if (!title) {
    return NextResponse.json({ error: 'Please enter a title.' }, { status: 400 })
  }

  // Create training + auto-assign to selected staff
  const training = await db.trainingModule.create({
    data: {
      title,
      description,
      category,
      duration,
      mandatory,
      assignments: assignTo.length > 0
        ? { create: assignTo.map((employeeId) => ({ employeeId })) }
        : undefined,
    },
    include: { assignments: true },
  })

  return NextResponse.json({ training }, { status: 201 })
}
