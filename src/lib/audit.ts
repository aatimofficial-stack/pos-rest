import { db } from '@/lib/db'
import type { SessionUser } from '@/lib/auth'

export async function auditLog(
  session: SessionUser,
  action: string,
  entity: string,
  entityId?: string,
  before?: unknown,
  after?: unknown,
): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        userId: session.userId,
        userName: session.name,
        action,
        entity,
        entityId,
        before: before ? JSON.stringify(before) : null,
        after: after ? JSON.stringify(after) : null,
      },
    })
  } catch (err) {
    console.error('auditLog failed:', err)
  }
}

export async function notify(userId: string | null, type: string, title: string, body: string, link?: string): Promise<void> {
  try { await db.notification.create({ data: { userId, type, title, body, link } }) }
  catch (err) { console.error('notify failed:', err) }
}

export async function notifyManagers(type: string, title: string, body: string, link?: string): Promise<void> {
  try {
    const managers = await db.user.findMany({ where: { role: { in: ['owner', 'manager'] } }, select: { id: true } })
    for (const m of managers) await notify(m.id, type, title, body, link)
  } catch (err) { console.error('notifyManagers failed:', err) }
}
