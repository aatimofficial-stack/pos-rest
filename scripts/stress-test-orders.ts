/**
 * Stress Test: 5 concurrent order submissions
 * Run: bunx tsx scripts/stress-test-orders.ts
 * 
 * This simulates 5 waiters all submitting orders at the exact same millisecond.
 * The system should process all 5 without any SQLITE_BUSY errors.
 */

import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  console.log('=== Stress Test: 5 Concurrent Orders ===\n')

  // Apply WAL mode optimizations
  await db.$executeRawUnsafe('PRAGMA journal_mode=WAL')
  await db.$executeRawUnsafe('PRAGMA synchronous=NORMAL')
  await db.$executeRawUnsafe('PRAGMA busy_timeout=10000')
  await db.$executeRawUnsafe('PRAGMA cache_size=-64000')
  console.log('✓ WAL mode and PRAGMAs applied')

  // Get a menu item to order
  const menuItem = await db.menuItem.findFirst({ where: { isAvailable: true } })
  if (!menuItem) { console.error('No menu items found!'); process.exit(1) }

  const user = await db.user.findFirst({ where: { role: 'owner' } })
  if (!user) { console.error('No owner user found!'); process.exit(1) }

  // Get current order count
  const beforeCount = await db.order.count()
  console.log(`Orders before test: ${beforeCount}`)

  // Create 5 orders simultaneously
  const startTime = Date.now()
  console.log('Submitting 5 orders simultaneously...')

  const promises = Array.from({ length: 5 }, async (_, i) => {
    const orderStart = Date.now()
    try {
      // Simulate the order creation flow (simplified — no write queue here, just raw Prisma)
      const existing = await db.systemSetting.findUnique({ where: { key: '_orderCounter' } })
      const counter = await db.systemSetting.upsert({
        where: { key: '_orderCounter' },
        update: { value: String(Number(existing?.value ?? '1000') + 1) },
        create: { key: '_orderCounter', value: '1001' },
      })
      const orderNumber = Number(counter.value)

      const subtotal = menuItem.price * 2
      const tax = Math.round(subtotal * 0.05)
      const total = subtotal + tax

      const order = await db.order.create({
        data: {
          number: orderNumber,
          orderType: i % 2 === 0 ? 'dine_in' : 'takeaway',
          status: 'sent',
          subtotal, tax, total,
          sentAt: new Date(),
          createdBy: user.id,
          items: {
            create: [{
              itemId: menuItem.id,
              itemName: menuItem.name,
              itemPrice: menuItem.price,
              quantity: 2,
              status: 'pending',
            }],
          },
        },
      })

      // Decrement inventory
      const recipe = await db.recipe.findFirst({ where: { menuItemId: menuItem.id }, include: { ingredients: true } })
      if (recipe) {
        for (const ing of recipe.ingredients) {
          await db.inventoryItem.update({ where: { id: ing.inventoryItemId }, data: { quantity: { decrement: ing.quantity * 2 } } })
          await db.stockMovement.create({ data: { itemId: ing.inventoryItemId, type: 'sale', quantity: -ing.quantity * 2, reason: `Order #${orderNumber}`, refType: 'Order', refId: order.id, createdBy: user.id } })
        }
      }

      const elapsed = Date.now() - orderStart
      console.log(`  Order #${orderNumber} created in ${elapsed}ms ✓`)
      return { success: true, orderNumber, elapsed }
    } catch (err) {
      const elapsed = Date.now() - orderStart
      console.error(`  Order ${i + 1} FAILED in ${elapsed}ms:`, String(err).slice(0, 100))
      return { success: false, error: String(err), elapsed }
    }
  })

  const results = await Promise.all(promises)
  const totalTime = Date.now() - startTime

  const successCount = results.filter(r => r.success).length
  const failCount = results.filter(r => !r.success).length

  console.log(`\n=== Results ===`)
  console.log(`Total time: ${totalTime}ms`)
  console.log(`Success: ${successCount}/5`)
  console.log(`Failed: ${failCount}/5`)
  console.log(`Avg per order: ${Math.round(results.reduce((s, r) => s + r.elapsed, 0) / results.length)}ms`)

  const afterCount = await db.order.count()
  console.log(`Orders after test: ${afterCount} (added ${afterCount - beforeCount})`)

  if (failCount > 0) {
    console.log('\n⚠️  Some orders failed! The write queue or WAL mode may need tuning.')
    process.exit(1)
  } else {
    console.log('\n✅ All 5 orders processed successfully with zero conflicts!')
    process.exit(0)
  }
}

main().catch(console.error)
