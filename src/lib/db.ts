import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

// === SQLite Performance Optimization for High Concurrency ===
// Configures SQLite for 5+ simultaneous waiters and 15,000+ daily orders.
//
// CRITICAL: WAL (Write-Ahead Logging) mode allows:
// - Multiple readers concurrently with 1 writer
// - No read locks during writes
// - This is THE fix for "database is locked" errors
//
// Other settings:
// - synchronous=NORMAL: Safe with WAL, 5-10x faster than FULL
// - busy_timeout=10000: Wait 10s for locks instead of failing instantly
// - cache_size=-64000: 64MB page cache (vs default 2MB)
// - mmap_size=268435456: 256MB memory-mapped I/O
// - temp_store=MEMORY: Temp tables in RAM

let pragmasApplied = false

export async function optimizeDatabase(): Promise<void> {
  if (pragmasApplied) return
  pragmasApplied = true

  try {
    // $queryRaw works for PRAGMAs that return values
    await db.$queryRaw`PRAGMA journal_mode=WAL`
    await db.$queryRaw`PRAGMA synchronous=NORMAL`
    await db.$queryRaw`PRAGMA busy_timeout=10000`
    await db.$queryRaw`PRAGMA cache_size=-64000`
    await db.$queryRaw`PRAGMA mmap_size=268435456`
    await db.$queryRaw`PRAGMA temp_store=MEMORY`

    console.log('[DB] SQLite optimized: WAL mode, 64MB cache, 10s busy timeout, 256MB mmap')
  } catch (err) {
    console.error('[DB] Failed to apply PRAGMAs:', err)
  }
}

// Apply on server start
optimizeDatabase()

// Graceful shutdown — checkpoint WAL and close cleanly
process.on('beforeExit', async () => {
  try {
    await db.$queryRaw`PRAGMA wal_checkpoint(TRUNCATE)`
    await db.$disconnect()
  } catch {
    // Ignore
  }
})
