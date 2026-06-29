import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const { id } = await params
  const body = await req.json()
  const action = String(body?.action ?? '')

  // Update task status
  if (action === 'status') {
    const status = String(body?.status ?? '')
    if (!['pending', 'in_progress', 'done', 'cancelled'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status.' }, { status: 400 })
    }
    const task = await db.task.update({ where: { id }, data: { status } })
    return NextResponse.json({ task })
  }

  // Mark assignment done
  if (action === 'complete-assignment') {
    const assignmentId = String(body?.assignmentId ?? '')
    await db.taskAssignment.update({
      where: { id: assignmentId },
      data: { status: 'done', completedAt: new Date() },
    })
    return NextResponse.json({ ok: true })
  }

  // Toggle checklist item
  if (action === 'toggle-checklist') {
    const itemId = String(body?.itemId ?? '')
    const item = await db.checklistItem.findUnique({ where: { id: itemId } })
    if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 })
    const updated = await db.checklistItem.update({
      where: { id: itemId },
      data: { done: !item.done },
    })
    return NextResponse.json({ item: updated })
  }

  // Add checklist item
  if (action === 'add-checklist') {
    const text = String(body?.text ?? '').trim()
    if (!text) return NextResponse.json({ error: 'Enter text.' }, { status: 400 })
    const item = await db.checklistItem.create({
      data: { taskId: id, text, order: 0 },
    })
    return NextResponse.json({ item })
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
