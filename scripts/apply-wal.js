const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

async function main() {
  console.log('Applying WAL mode and performance PRAGMAs...')
  
  // Use $queryRaw for PRAGMAs that return data
  await db.$queryRaw`PRAGMA journal_mode=WAL`
  await db.$queryRaw`PRAGMA synchronous=NORMAL`
  await db.$queryRaw`PRAGMA busy_timeout=10000`
  await db.$queryRaw`PRAGMA cache_size=-64000`
  await db.$queryRaw`PRAGMA mmap_size=268435456`
  await db.$queryRaw`PRAGMA temp_store=MEMORY`
  
  const mode = await db.$queryRaw`PRAGMA journal_mode`
  const sync = await db.$queryRaw`PRAGMA synchronous`
  const busy = await db.$queryRaw`PRAGMA busy_timeout`
  const cache = await db.$queryRaw`PRAGMA cache_size`
  
  console.log('✓ journal_mode:', JSON.stringify(mode))
  console.log('✓ synchronous:', JSON.stringify(sync))
  console.log('✓ busy_timeout:', JSON.stringify(busy))
  console.log('✓ cache_size:', JSON.stringify(cache))
  
  await db.$disconnect()
  console.log('Done! WAL mode is now active.')
}

main().catch(e => { console.error(e); process.exit(1) })
