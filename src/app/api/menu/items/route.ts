import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const items = await db.menuItem.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { category: true, modifierGroups: { include: { options: true }, orderBy: { sortOrder: 'asc' } } },
    where: { deletedAt: null },
  })

  return NextResponse.json({ items })
}

function parseBody(body: Record<string, unknown>) {
  const name = String(body?.name ?? '').trim()
  const description = body?.description ? String(body.description).trim() : null
  const price = Number(body?.price ?? 0)
  const cost = Number(body?.cost ?? 0)
  const emoji = String(body?.emoji ?? '🍽️').trim() || '🍽️'
  const categoryId = String(body?.categoryId ?? '')
  const station = String(body?.station ?? 'General').trim() || 'General'
  const isAvailable = Boolean(body?.isAvailable ?? true)
  const isVegetarian = Boolean(body?.isVegetarian ?? false)
  const isVegan = Boolean(body?.isVegan ?? false)
  const spiceLevel = Math.min(3, Math.max(0, Number(body?.spiceLevel ?? 0)))
  const allergens = Array.isArray(body?.allergens)
    ? (body.allergens as unknown[]).map((a) => String(a)).filter(Boolean).join(',')
    : body?.allergens ? String(body.allergens) : null
  const calories = body?.calories !== undefined && body?.calories !== null && body?.calories !== '' ? Number(body.calories) : null
  const protein = body?.protein !== undefined && body?.protein !== null && body?.protein !== '' ? Number(body.protein) : null
  const fat = body?.fat !== undefined && body?.fat !== null && body?.fat !== '' ? Number(body.fat) : null
  const carbs = body?.carbs !== undefined && body?.carbs !== null && body?.carbs !== '' ? Number(body.carbs) : null
  const preparationTime = body?.preparationTime !== undefined && body?.preparationTime !== null && body?.preparationTime !== '' ? Number(body.preparationTime) : null
  const barcode = body?.barcode ? String(body.barcode).trim() : null

  return {
    name, description, price, cost, emoji, categoryId, station, isAvailable,
    isVegetarian, isVegan, spiceLevel, allergens,
    calories, protein, fat, carbs, preparationTime, barcode,
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const data = parseBody(body)

  if (!data.name || !data.categoryId || data.price < 0) {
    return NextResponse.json({ error: 'Please fill all required fields.' }, { status: 400 })
  }

  const item = await db.menuItem.create({ data })

  return NextResponse.json({ item }, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const body = await req.json()
  const id = String(body?.id ?? '')
  const data = parseBody(body)

  if (!id || !data.name || !data.categoryId || data.price < 0) {
    return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 })
  }

  const item = await db.menuItem.update({ where: { id }, data })

  return NextResponse.json({ item })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can do this.' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const id = String(searchParams.get('id') ?? '')

  if (!id) {
    return NextResponse.json({ error: 'Missing item id.' }, { status: 400 })
  }

  // Soft-delete to preserve order history references
  await db.menuItem.update({ where: { id }, data: { deletedAt: new Date(), isAvailable: false } })

  return NextResponse.json({ ok: true })
}
