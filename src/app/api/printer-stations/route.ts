import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, canManage } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Login first.' }, { status: 401 })
  const stations = await db.printerStation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } })
  return NextResponse.json({ stations })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || !canManage(session)) return NextResponse.json({ error: 'Manager only.' }, { status: 403 })
  const body = await req.json()
  const station = await db.printerStation.create({ data: { name: String(body.name), ipAddress: body.ipAddress || null, port: Number(body.port ?? 9100), paperSize: String(body.paperSize ?? '80mm'), type: String(body.type ?? 'receipt'), stations: body.stations ? JSON.stringify(body.stations) : null, isActive: true } })
  return NextResponse.json({ station }, { status: 201 })
}