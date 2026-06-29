// Add Al Meer restaurant menu items
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

type Item = { name: string; price: number }
type Category = { name: string; emoji: string; items: Item[] }

const menu: Category[] = [
  {
    name: 'Rolls',
    emoji: '🌯',
    items: [
      { name: 'Al Meer Special Roll', price: 350 },
      { name: 'Chicken Chatni Roll', price: 250 },
      { name: 'Chicken Ketchup Roll', price: 250 },
      { name: 'Chicken Mayo Roll', price: 280 },
      { name: 'Chicken Reshmi Chatni Roll', price: 260 },
      { name: 'Chicken Reshmi Ketchup Roll', price: 260 },
      { name: 'Chicken Reshmi Mayo Roll', price: 280 },
      { name: 'Vegetable Roll', price: 150 },
    ],
  },
  {
    name: 'Burgers',
    emoji: '🍔',
    items: [
      { name: 'Al Meer Special Burger', price: 400 },
      { name: 'Sada Burger', price: 130 },
      { name: 'Chicken Burger', price: 220 },
      { name: 'Zinger Burger', price: 300 },
      { name: 'Tikka Burger', price: 240 },
    ],
  },
  {
    name: 'Fries & Snacks',
    emoji: '🍟',
    items: [
      { name: 'Fries (Single)', price: 100 },
      { name: 'Fries (Double)', price: 200 },
      { name: 'Chaat', price: 100 },
      { name: 'Samosa', price: 40 },
    ],
  },
  {
    name: 'Paratha',
    emoji: '🫓',
    items: [
      { name: 'Chicken Paratha', price: 200 },
      { name: 'Aloo Paratha', price: 100 },
      { name: 'Puri Paratha', price: 50 },
      { name: 'Plain Paratha', price: 50 },
    ],
  },
  {
    name: 'B.B.Q',
    emoji: '🍖',
    items: [
      { name: 'Chicken (Leg)', price: 350 },
      { name: 'Chicken (Chest)', price: 400 },
      { name: 'Chicken Boti', price: 250 },
      { name: 'Chicken Malai', price: 280 },
      { name: 'Chicken Reshmi Kabab', price: 300 },
    ],
  },
  {
    name: 'Chai & Tea',
    emoji: '☕',
    items: [
      { name: 'Doodh Pati Chai', price: 70 },
      { name: 'Sulemani Chai', price: 30 },
      { name: 'Green Tea', price: 30 },
      { name: 'Lemon Tea', price: 50 },
    ],
  },
  {
    name: 'Sandwiches',
    emoji: '🥪',
    items: [
      { name: 'Chicken Sandwich', price: 250 },
    ],
  },
]

async function main() {
  let sortOrder = 100 // start high so they appear after existing categories
  let itemSort = 100
  let addedCats = 0
  let addedItems = 0

  for (const cat of menu) {
    // Find or create category
    let category = await prisma.menuCategory.findFirst({ where: { name: cat.name } })
    if (!category) {
      category = await prisma.menuCategory.create({
        data: { name: cat.name, emoji: cat.emoji, sortOrder: sortOrder++ },
      })
      addedCats++
    } else {
      // Update emoji if different
      if (category.emoji !== cat.emoji) {
        await prisma.menuCategory.update({ where: { id: category.id }, data: { emoji: cat.emoji } })
      }
    }

    // Add items
    for (const item of cat.items) {
      const existing = await prisma.menuItem.findFirst({ where: { name: item.name } })
      if (!existing) {
        await prisma.menuItem.create({
          data: {
            name: item.name,
            price: item.price,
            emoji: '🍽️',
            categoryId: category.id,
            isAvailable: true,
            sortOrder: itemSort++,
          },
        })
        addedItems++
      }
    }
  }

  console.log(`✓ Added ${addedCats} new categories`)
  console.log(`✓ Added ${addedItems} new menu items`)
  console.log(`✓ Total categories in menu: ${await prisma.menuCategory.count()}`)
  console.log(`✓ Total items in menu: ${await prisma.menuItem.count()}`)
}

main()
  .catch((e) => {
    console.error('Failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
