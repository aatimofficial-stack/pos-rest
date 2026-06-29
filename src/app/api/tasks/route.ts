import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const planType = searchParams.get('plan') // today | weekly | monthly
  const status = searchParams.get('status')
  const type = searchParams.get('type') // task | event | checklist

  const where: Record<string, unknown> = {}
  if (planType) where.planType = planType
  if (status && status !== 'all') where.status = status
  if (type && type !== 'all') where.type = type

  const tasks = await db.task.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      assignments: { include: { employee: true } },
      checklistItems: { orderBy: { order: 'asc' } },
    },
    take: 200,
  })

  return NextResponse.json({
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      type: t.type,
      status: t.status,
      priority: t.priority,
      planType: t.planType,
      dueDate: t.dueDate?.toISOString(),
      createdAt: t.createdAt.toISOString(),
      assignments: t.assignments.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        employeeName: a.employee.name,
        status: a.status,
        completedAt: a.completedAt?.toISOString(),
      })),
      checklistItems: t.checklistItems,
      checklistProgress: t.checklistItems.length > 0
        ? Math.round((t.checklistItems.filter((c) => c.done).length / t.checklistItems.length) * 100)
        : 0,
    })),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const body = await req.json()
  const title = String(body?.title ?? '').trim()
  const description = body?.description ? String(body.description) : null
  const type = String(body?.type ?? 'task')
  const priority = String(body?.priority ?? 'normal')
  const planType = String(body?.planType ?? 'today')
  const dueDate = body?.dueDate ? new Date(body.dueDate) : null
  const assignedTo: string[] = Array.isArray(body?.assignedTo) ? body.assignedTo : []
  const checklist: string[] = Array.isArray(body?.checklist) ? body.checklist : []

  if (!title) {
    return NextResponse.json({ error: 'Please enter a task title.' }, { status: 400 })
  }

  const task = await db.task.create({
    data: {
      title,
      description,
      type,
      priority,
      planType,
      dueDate,
      createdBy: session.userId,
      assignments: assignedTo.length > 0
        ? { create: assignedTo.map((employeeId) => ({ employeeId })) }
        : undefined,
      checklistItems: checklist.length > 0
        ? { create: checklist.map((text, i) => ({ text, order: i })) }
        : undefined,
    },
    include: { assignments: { include: { employee: true } }, checklistItems: true },
  })

  return NextResponse.json({ task }, { status: 201 })
}
