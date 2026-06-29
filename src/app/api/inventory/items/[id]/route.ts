import { NextRequest, NextResponse } from 'next/server'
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
}