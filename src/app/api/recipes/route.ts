import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  const recipes = await db.recipe.findMany({
    include: {
      menuItem: true,
      ingredients: { include: { inventoryItem: true } },
    },
  })

  return NextResponse.json({
    recipes: recipes.map((r) => {
      // Total cost of ALL ingredients (for the full batch)
      const batchCost = r.ingredients.reduce(
        (s, ing) => s + ing.quantity * ing.inventoryItem.costPerUnit,
        0
      )
      // Yield = number of portions this batch produces
      const yieldQty = r.yield > 0 ? r.yield : 1
      // Per-portion cost = batch cost / yield
      const costPerPortion = batchCost / yieldQty
      const price = r.menuItem.price
      const profit = price - costPerPortion
      const margin = price > 0 ? Math.round((profit / price) * 100) : 0

      return {
        id: r.id,
        menuItemId: r.menuItemId,
        menuItemName: r.menuItem.name,
        menuItemPrice: price,
        yield: r.yield,
        ingredients: r.ingredients.map((ing) => ({
          id: ing.id,
          itemId: ing.inventoryItemId,
          itemName: ing.inventoryItem.name,
          quantity: ing.quantity,
          unit: ing.unit,
          costPerUnit: ing.inventoryItem.costPerUnit,
          totalCost: ing.quantity * ing.inventoryItem.costPerUnit,
        })),
        batchCost,
        batchCostFormatted: formatCurrency(batchCost),
        costPerPortion,
        costPerPortionFormatted: formatCurrency(costPerPortion),
        totalCost: costPerPortion, // kept for backward compat with UI
        profit,
        margin,
      }
    }),
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can add recipes.' }, { status: 403 })
  }

  const body = await req.json()
  const menuItemId = String(body?.menuItemId ?? '')
  const yieldQty = Number(body?.yield ?? 1)
  const ingredients: Array<{ itemId: string; quantity: number; unit: string }> = body?.ingredients ?? []

  if (!menuItemId || ingredients.length === 0) {
    return NextResponse.json({ error: 'Please pick a menu item and add ingredients.' }, { status: 400 })
  }

  // Delete existing recipe for this menu item, then create new
  await db.recipe.deleteMany({ where: { menuItemId } })

  // Calculate cost per portion and save it to the menu item
  const inventoryItems = await db.inventoryItem.findMany({
    where: { id: { in: ingredients.map((i) => i.itemId) } },
  })
  const invMap: Record<string, { costPerUnit: number; unit: string }> = {}
  for (const inv of inventoryItems) {
    invMap[inv.id] = { costPerUnit: inv.costPerUnit, unit: inv.unit }
  }
  const batchCost = ingredients.reduce((sum, ing) => {
    const inv = invMap[ing.itemId]
    return sum + (inv ? ing.quantity * inv.costPerUnit : 0)
  }, 0)
  const costPerPortion = yieldQty > 0 ? batchCost / yieldQty : batchCost
  const roundedCost = Math.round(costPerPortion * 100) / 100

  // Use interactive transaction to create recipe + update menu item cost
  const recipe = await db.$transaction(async (tx) => {
    const newRecipe = await tx.recipe.create({
      data: {
        menuItemId,
        yield: yieldQty,
        ingredients: {
          create: ingredients.map((ing) => ({
            inventoryItemId: ing.itemId,
            quantity: ing.quantity,
            unit: ing.unit,
          })),
        },
      },
      include: { ingredients: true },
    })
    // Save the calculated cost per portion to the menu item
    await tx.menuItem.update({
      where: { id: menuItemId },
      data: { cost: roundedCost },
    })
    return newRecipe
  })

  return NextResponse.json({ recipe, costPerPortion: roundedCost }, { status: 201 })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  if (!['owner', 'manager'].includes(session.role)) {
    return NextResponse.json({ error: 'Only owner or manager can delete recipes.' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const id = String(searchParams.get('id') ?? '')

  if (!id) {
    return NextResponse.json({ error: 'Missing recipe id.' }, { status: 400 })
  }

  await db.recipe.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
