import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please login first.' }, { status: 401 })
  }

  // Load all data we need
  const [menuItems, categories, recipes, orders] = await Promise.all([
    db.menuItem.findMany({
      include: { category: true },
      orderBy: { name: 'asc' },
    }),
    db.menuCategory.findMany({
      include: { items: { select: { id: true, name: true, price: true, isAvailable: true } } },
      orderBy: { sortOrder: 'asc' },
    }),
    db.recipe.findMany({
      include: {
        menuItem: true,
        ingredients: { include: { inventoryItem: true } },
      },
    }),
    db.order.findMany({
      where: { status: 'paid' },
      include: { items: true },
    }),
  ])

  // Count how many times each menu item was sold
  const salesCount: Record<string, { count: number; revenue: number }> = {}
  for (const order of orders) {
    for (const item of order.items) {
      if (!salesCount[item.itemId]) salesCount[item.itemId] = { count: 0, revenue: 0 }
      salesCount[item.itemId].count += item.quantity
      salesCount[item.itemId].revenue += item.itemPrice * item.quantity
    }
  }

  // Build recipe cost lookup
  const recipeMap: Record<string, { cost: number; ingredients: string[] }> = {}
  for (const r of recipes) {
    const batchCost = r.ingredients.reduce((s, ing) => s + ing.quantity * ing.inventoryItem.costPerUnit, 0)
    const yieldQty = r.yield > 0 ? r.yield : 1
    recipeMap[r.menuItemId] = {
      cost: batchCost / yieldQty,
      ingredients: r.ingredients.map((i) => i.inventoryItemId),
    }
  }

  // Merge all data per menu item
  const items = menuItems.map((mi) => {
    const sales = salesCount[mi.id] ?? { count: 0, revenue: 0 }
    const recipe = recipeMap[mi.id]
    const cost = recipe?.cost ?? mi.cost
    const profit = mi.price - cost
    const margin = mi.price > 0 ? Math.round((profit / mi.price) * 100) : 0
    return {
      id: mi.id,
      name: mi.name,
      price: mi.price,
      cost,
      profit,
      margin,
      categoryId: mi.categoryId,
      categoryName: mi.category.name,
      emoji: mi.emoji,
      isAvailable: mi.isAvailable,
      hasRecipe: !!recipe,
      hasDescription: !!(mi.description && mi.description.trim().length > 0),
      descriptionLength: mi.description?.trim().length ?? 0,
      salesCount: sales.count,
      revenue: sales.revenue,
      ingredients: recipe?.ingredients ?? [],
      isVegetarian: mi.isVegetarian,
      isVegan: mi.isVegan,
      spiceLevel: mi.spiceLevel,
      allergens: mi.allergens,
      station: mi.station,
    }
  })

  // === 1. FINANCIAL & PROFITABILITY (BCG Matrix) ===
  // Calculate averages to classify items
  const itemsWithSales = items.filter((i) => i.salesCount > 0)
  const avgSales = itemsWithSales.length > 0
    ? itemsWithSales.reduce((s, i) => s + i.salesCount, 0) / itemsWithSales.length
    : 0
  const itemsWithMargin = items.filter((i) => i.hasRecipe)
  const avgMargin = itemsWithMargin.length > 0
    ? itemsWithMargin.reduce((s, i) => s + i.margin, 0) / itemsWithMargin.length
    : 0

  const classify = (item: typeof items[0]) => {
    if (!item.hasRecipe) return 'no_recipe'
    const highSales = item.salesCount >= avgSales
    const highMargin = item.margin >= avgMargin
    if (highSales && highMargin) return 'star'        // 🏆 Winner
    if (highSales && !highMargin) return 'workhorse'   // 🐎 Workhorse
    if (!highSales && highMargin) return 'puzzle'      // 🤔 Puzzle
    return 'dog'                                        // 🐶 Slow Mover
  }

  const bcgMatrix = {
    avgSales: Math.round(avgSales * 10) / 10,
    avgMargin: Math.round(avgMargin),
    stars: items.filter((i) => classify(i) === 'star').map(simpleItem),
    workhorses: items.filter((i) => classify(i) === 'workhorse').map(simpleItem),
    puzzles: items.filter((i) => classify(i) === 'puzzle').map(simpleItem),
    dogs: items.filter((i) => classify(i) === 'dog').map(simpleItem),
    noRecipe: items.filter((i) => classify(i) === 'no_recipe').map(simpleItem),
    recommendations: [
      items.filter((i) => classify(i) === 'star').length > 0
        ? `You have ${items.filter((i) => classify(i) === 'star').length} winner(s) — keep them, they sell well and make good profit. Feature them prominently.`
        : 'No clear winners yet — aim for items that sell well AND have good profit margins.',
      items.filter((i) => classify(i) === 'workhorse').length > 0
        ? `You have ${items.filter((i) => classify(i) === 'workhorse').length} workhorse(s) — they sell well but profit is low. Try raising price by 5-10% or reducing ingredient cost.`
        : '',
      items.filter((i) => classify(i) === 'puzzle').length > 0
        ? `You have ${items.filter((i) => classify(i) === 'puzzle').length} puzzle(s) — good profit but not selling. Promote them, improve photos, or offer as combo.`
        : '',
      items.filter((i) => classify(i) === 'dog').length > 0
        ? `You have ${items.filter((i) => classify(i) === 'dog').length} slow mover(s) — consider cutting these from the menu or reworking the recipe.`
        : '',
    ].filter(Boolean),
  }

  // === 2. CUSTOMER PSYCHOLOGY & PRICING ===
  const prices = items.map((i) => i.price).sort((a, b) => a - b)
  const maxPrice = prices.length > 0 ? prices[prices.length - 1] : 0
  const minPrice = prices.length > 0 ? prices[0] : 0
  const avgPrice = prices.length > 0 ? prices.reduce((s, p) => s + p, 0) / prices.length : 0

  // Price anchoring: the highest priced item makes others look cheaper
  const anchorItems = items.filter((i) => i.price === maxPrice).map((i) => ({ name: i.name, price: i.price }))

  // Charm pricing: prices ending in 9 or 99 (e.g., 99, 199, 499)
  const charmPriced = items.filter((i) => {
    const p = Math.round(i.price)
    return p % 10 === 9 || p % 100 === 99
  }).map((i) => ({ name: i.name, price: i.price }))

  // Round-number pricing (e.g., 100, 500, 1000)
  const roundPriced = items.filter((i) => {
    const p = i.price
    return p % 100 === 0 || p % 500 === 0
  }).map((i) => ({ name: i.name, price: i.price }))

  // Price clustering: find groups of items at similar price points
  const priceBuckets: Record<string, number> = {}
  for (const p of prices) {
    const bucket = Math.floor(p / 200) * 200 // ₨200 buckets
    const label = `${formatCurrency(bucket)} - ${formatCurrency(bucket + 199)}`
    priceBuckets[label] = (priceBuckets[label] ?? 0) + 1
  }
  const clusters = Object.entries(priceBuckets)
    .map(([range, count]) => ({ range, count }))
    .sort((a, b) => b.count - a.count)

  // Price jump sensitivity: big gaps between consecutive items
  const jumps: Array<{ from: string; to: string; fromPrice: number; toPrice: number; jump: number }> = []
  const sortedByPrice = [...items].sort((a, b) => a.price - b.price)
  for (let i = 1; i < sortedByPrice.length; i++) {
    const jump = sortedByPrice[i].price - sortedByPrice[i - 1].price
    if (jump > avgPrice * 0.3 && sortedByPrice[i - 1].price > 0) {
      jumps.push({
        from: sortedByPrice[i - 1].name,
        to: sortedByPrice[i].name,
        fromPrice: sortedByPrice[i - 1].price,
        toPrice: sortedByPrice[i].price,
        jump: Math.round((jump / sortedByPrice[i - 1].price) * 100),
      })
    }
  }

  const pricingPsychology = {
    maxPrice,
    minPrice,
    avgPrice: Math.round(avgPrice),
    priceRange: formatCurrency(minPrice) + ' – ' + formatCurrency(maxPrice),
    anchorItems,
    charmPriced,
    roundPriced,
    clusters,
    bigJumps: jumps.slice(0, 5),
    recommendations: [
      maxPrice > 0 && minPrice > 0 && maxPrice / minPrice > 4
        ? `Your most expensive item is ${Math.round(maxPrice / minPrice)}x your cheapest. This is a strong anchor — customers will see mid-range items as good value.`
        : 'Consider adding one premium-priced item to make your regular items look more affordable.',
      charmPriced.length < items.length / 3
        ? `${charmPriced.length} of ${items.length} items use charm pricing (ending in 9). Consider pricing more items at ₨99, ₨199, ₨499 — customers perceive these as significantly cheaper.`
        : `${charmPriced.length} items use charm pricing — good! Customers perceive ₨499 as much cheaper than ₨500.`,
      jumps.length > 0
        ? `Found ${jumps.length} big price jumps between items. Large gaps can make customers hesitate — try to fill the gaps with mid-range options.`
        : 'Price gaps between items are smooth — good menu flow.',
    ].filter(Boolean),
  }

  // === 3. MENU STRUCTURE & DESIGN ===
  const totalItems = items.length
  const categoryBalance = categories.map((c) => ({
    name: c.name,
    emoji: c.emoji,
    itemCount: c.items.length,
    availableCount: c.items.filter((i) => i.isAvailable).length,
    percentage: totalItems > 0 ? Math.round((c.items.length / totalItems) * 100) : 0,
  }))

  // Choice overload: more than 7-8 items per category is overwhelming
  const overloadedCategories = categoryBalance.filter((c) => c.itemCount > 8)

  // Description analysis
  const itemsWithDesc = items.filter((i) => i.hasDescription)
  const itemsWithoutDesc = items.filter((i) => !i.hasDescription)
  const avgDescLength = itemsWithDesc.length > 0
    ? Math.round(itemsWithDesc.reduce((s, i) => s + i.descriptionLength, 0) / itemsWithDesc.length)
    : 0

  const menuStructure = {
    totalItems,
    totalCategories: categories.length,
    avgItemsPerCategory: categories.length > 0 ? Math.round(totalItems / categories.length) : 0,
    categoryBalance,
    overloadedCategories: overloadedCategories.map((c) => ({ name: c.name, itemCount: c.itemCount })),
    itemsWithDescription: itemsWithDesc.length,
    itemsWithoutDescription: itemsWithoutDesc.length,
    avgDescLength,
    recommendations: [
      overloadedCategories.length > 0
        ? `${overloadedCategories.length} categor${overloadedCategories.length > 1 ? 'ies have' : 'y has'} too many items (8+). Customers get overwhelmed with too many choices — consider splitting or removing slow sellers.`
        : 'Category sizes look good — not too overwhelming.',
      itemsWithoutDesc.length > 0
        ? `${itemsWithoutDesc.length} items have no description. Adding a 1-2 line description can increase sales by 20-30%.`
        : 'All items have descriptions — great!',
      avgDescLength > 0 && avgDescLength < 20
        ? `Average description is only ${avgDescLength} characters. Aim for 30-50 characters to describe the dish enticingly.`
        : avgDescLength > 100
          ? `Average description is ${avgDescLength} characters — a bit long. Keep it to 30-50 characters for quick scanning.`
          : 'Description lengths look good.',
    ].filter(Boolean),
  }

  // === 4. OPERATIONAL & KITCHEN EFFICIENCY ===
  // Ingredient cross-utilization: which ingredients are used across multiple recipes
  const ingredientUsage: Record<string, { name: string; unit: string; recipes: string[] }> = {}
  for (const r of recipes) {
    for (const ing of r.ingredients) {
      if (!ingredientUsage[ing.inventoryItemId]) {
        ingredientUsage[ing.inventoryItemId] = {
          name: ing.inventoryItem.name,
          unit: ing.inventoryItem.unit,
          recipes: [],
        }
      }
      if (!ingredientUsage[ing.inventoryItemId].recipes.includes(r.menuItem.name)) {
        ingredientUsage[ing.inventoryItemId].recipes.push(r.menuItem.name)
      }
    }
  }
  const crossUtilization = Object.values(ingredientUsage)
    .map((u) => ({ name: u.name, unit: u.unit, usedInCount: u.recipes.length, dishes: u.recipes }))
    .sort((a, b) => b.usedInCount - a.usedInCount)

  const itemsWithoutRecipes = items.filter((i) => !i.hasRecipe).map((i) => ({ name: i.name, category: i.categoryName }))

  const kitchenEfficiency = {
    recipesCount: recipes.length,
    itemsWithoutRecipes,
    crossUtilization: crossUtilization.slice(0, 10),
    highCrossUseIngredients: crossUtilization.filter((i) => i.usedInCount >= 3).map((i) => ({ name: i.name, count: i.usedInCount })),
    recommendations: [
      itemsWithoutRecipes.length > 0
        ? `${itemsWithoutRecipes.length} menu items have no recipe set up. Add recipes to track costs and identify inefficiencies.`
        : 'All menu items have recipes — great cost tracking!',
      crossUtilization.filter((i) => i.usedInCount >= 3).length > 0
        ? `${crossUtilization.filter((i) => i.usedInCount >= 3).length} ingredients are used across 3+ dishes. High cross-utilization means less waste and simpler prep.`
        : 'Try to use key ingredients across multiple dishes — it reduces waste and simplifies kitchen prep.',
    ].filter(Boolean),
  }

  // === 5. DIETARY TRENDS & INCLUSIVITY ===
  // Use real isVegetarian / spiceLevel / allergens fields on MenuItem
  const vegItems = items.filter((i) => i.isVegetarian)
  const nonVegItems = items.filter((i) => !i.isVegetarian)
  const spicyItems = items.filter((i) => i.spiceLevel >= 1)
  const veganItems = items.filter((i) => i.isVegan)

  // Aggregate allergen counts from comma-separated allergens field
  const allergenCounts: Record<string, number> = {}
  for (const it of menuItems) {
    if (it.allergens) {
      for (const a of it.allergens.split(',').map((s) => s.trim()).filter(Boolean)) {
        allergenCounts[a] = (allergenCounts[a] ?? 0) + 1
      }
    }
  }
  const topAllergens = Object.entries(allergenCounts)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const dietaryTrends = {
    totalItems,
    vegCount: vegItems.length,
    nonVegCount: nonVegItems.length,
    vegPercentage: totalItems > 0 ? Math.round((vegItems.length / totalItems) * 100) : 0,
    veganCount: veganItems.length,
    spicyCount: spicyItems.length,
    topAllergens,
    vegItems: vegItems.map((i) => ({ name: i.name, price: i.price })),
    nonVegItems: nonVegItems.map((i) => ({ name: i.name, price: i.price })),
    recommendations: [
      vegItems.length === 0
        ? 'No vegetarian items marked. Add vegetarian options and tick the "🌱 Vegetarian" box to capture 20-30% more customers.'
        : `${vegItems.length} vegetarian items (${Math.round((vegItems.length / totalItems) * 100)}% of menu) — ${vegItems.length < totalItems * 0.3 ? 'consider adding more veg options.' : 'good balance.'}`,
      nonVegItems.length === 0
        ? 'No meat items on the menu.'
        : `${nonVegItems.length} meat items on the menu.`,
      spicyItems.length > 0
        ? `${spicyItems.length} items marked with spice level. Customers appreciate spice indicators (🌶️) — keep them updated.`
        : 'No items have spice levels set. Use the spice level field (0-3) on each item.',
      `Allergen tracking is active — top allergens across your menu: ${topAllergens.length > 0 ? topAllergens.map((a) => a.id).join(', ') : 'none flagged yet'}.`,
    ].filter(Boolean),
  }

  // === SUMMARY ===
  const summary = {
    totalItems,
    totalCategories: categories.length,
    itemsWithRecipes: recipes.length,
    itemsSold: items.reduce((s, i) => s + i.salesCount, 0),
    totalRevenue: items.reduce((s, i) => s + i.revenue, 0),
    avgMargin: avgMargin,
    topItem: itemsWithSales.sort((a, b) => b.salesCount - a.salesCount)[0]?.name ?? 'N/A',
    mostProfitable: itemsWithMargin.sort((a, b) => b.profit - a.profit)[0]?.name ?? 'N/A',
    leastProfitable: itemsWithMargin.sort((a, b) => a.profit - b.profit)[0]?.name ?? 'N/A',
  }

  return NextResponse.json({
    summary,
    bcgMatrix,
    pricingPsychology,
    menuStructure,
    kitchenEfficiency,
    dietaryTrends,
  })
}

function simpleItem(i: {
  id: string; name: string; price: number; cost: number; profit: number; margin: number
  salesCount: number; revenue: number; categoryName: string; hasRecipe: boolean
}) {
  return {
    id: i.id,
    name: i.name,
    price: i.price,
    cost: i.cost,
    profit: i.profit,
    margin: i.margin,
    salesCount: i.salesCount,
    revenue: i.revenue,
    category: i.categoryName,
    hasRecipe: i.hasRecipe,
  }
}
