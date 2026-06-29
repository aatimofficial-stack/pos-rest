/**
 * Stress Test: 5 concurrent order submissions
 * Run: node scripts/stress-test-orders.js
 */
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

async function main() {
  console.log('=== Stress Test: 5 Concurrent Orders ===\n')

  // Apply WAL mode
  await db.$queryRaw`PRAGMA journal_mode=WAL`
  await db.$queryRaw`PRAGMA synchronous=NORMAL`
  await db.$queryRaw`PRAGMA busy_timeout=10000`
  await db.$queryRaw`PRAGMA cache_size=-64000`
  console.log('✓ WAL mode and PRAGMAs applied\n')

  const menuItem = await db.menuItem.findFirst({ where: { isAvailable: true } })
  if (!menuItem) { console.error('No menu items!'); process.exit(1) }

  const user = await db.user.findFirst({ where: { role: 'owner' } })
  if (!user) { console.error('No owner!'); process.exit(1) }

  const beforeCount = await db.order.count()
  console.log(`Orders before: ${beforeCount}`)
  console.log('Submitting 5 orders simultaneously...\n')

  const startTime = Date.now()

  const promises = Array.from({ length: 5 }, async (_, i) => {
    const orderStart = Date.now()
    try {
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
          items: { create: [{ itemId: menuItem.id, itemName: menuItem.name, itemPrice: menuItem.price, quantity: 2, status: 'pending' }] },
        },
      })

      const elapsed = Date.now() - orderStart
      console.log(`  Order #${orderNumber} created in ${elapsed}ms ✓`)
      return { success: true, orderNumber, elapsed }
    } catch (err) {
      const elapsed = Date.now() - orderStart
      console.error(`  Order ${i + 1} FAILED in ${elapsed}ms: ${String(err).slice(0, 100)}`)
      return { success: false, error: String(err).slice(0, 100), elapsed }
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
  console.log(`Orders after: ${afterCount} (added ${afterCount - beforeCount})`)

  if (failCount > 0) {
    console.log('\n⚠️  Some orders failed! Check WAL mode and busy_timeout.')
    process.exit(1)
  } else {
    console.log('\n✅ All 5 orders processed successfully — zero conflicts!')
    process.exit(0)
  }
}

main().catch(e => { console.error(e); process.exit(1) })
