import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, isOwner } from '@/lib/auth'
import { auditLog } from '@/lib/audit'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const branches = await db.branch.findMany({ where: { isActive: true } })
  return NextResponse.json({ branches })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !isOwner(session)) return NextResponse.json({ error: 'Owner only.' }, { status: 403 })
  const body = await req.json()
  const branch = await db.branch.create({ data: { name: String(body.name), address: body.address || null, phone: body.phone || null, currency: body.currency || 'PKR', taxRate: Number(body.taxRate ?? 0.05), taxInclusive: Boolean(body.taxInclusive ?? false) } })
  await auditLog(session, 'create', 'Branch', branch.id)
  return NextResponse.json({ branch }, { status: 201 })
}