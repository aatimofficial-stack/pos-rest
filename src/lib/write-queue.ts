/**
 * Write Queue — Serializes database writes to prevent SQLITE_BUSY errors
 * when 5+ waiters submit orders simultaneously.
 *
 * How it works:
 * 1. All write operations go through a single queue
 * 2. Each write waits for the previous one to complete before executing
 * 3. Reads are NOT queued (WAL mode allows concurrent reads)
 * 4. If a write fails with SQLITE_BUSY, it retries with exponential backoff
 *
 * This ensures 5 waiters can submit orders at the exact same millisecond
 * without any conflicts — the queue processes them one-by-one in ~5-10ms each.
 */

type QueueItem = {
  fn: () => Promise<unknown>
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
  retries: number
}

const writeQueue: QueueItem[] = []
let processing = false

const MAX_RETRIES = 3
const RETRY_BASE_MS = 200

async function processQueue(): Promise<void> {
  if (processing) return
  processing = true

  while (writeQueue.length > 0) {
    const item = writeQueue.shift()!
    try {
      const result = await item.fn()
      item.resolve(result)
    } catch (err) {
      const errMsg = String(err).toLowerCase()

      // Retry on SQLITE_BUSY or SQLITE_LOCKED
      if ((errMsg.includes('sqlite_busy') || errMsg.includes('sqlite_locked') || errMsg.includes('database is locked')) && item.retries < MAX_RETRIES) {
        item.retries++
        const delay = RETRY_BASE_MS * Math.pow(2, item.retries - 1)
        await new Promise(r => setTimeout(r, delay))
        // Re-queue at front (priority retry)
        writeQueue.unshift(item)
      } else {
        item.reject(err)
      }
    }
  }

  processing = false
}

/**
 * Execute a write operation through the queue.
 * Use this for any database mutation that could conflict with concurrent writes.
 *
 * Example:
 * ```ts
 * const order = await enqueueWrite(() => db.order.create({ data: {...} }))
 * ```
 */
export function enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    writeQueue.push({
      fn: fn as () => Promise<unknown>,
      resolve: (v) => resolve(v as T),
      reject,
      retries: 0,
    })
    processQueue()
  })
}

/**
 * Execute a transaction through the write queue.
 * This ensures the entire transaction runs atomically without interruption.
 *
 * Example:
 * ```ts
 * const result = await enqueueTransaction(async (tx) => {
 *   const order = await tx.order.create({ data: {...} })
 *   await tx.diningTable.update({ where: { id: tableId }, data: { status: 'occupied' } })
 *   return order
 * })
 * ```
 */
export function enqueueTransaction<T>(
  fn: (tx: import('@prisma/client').Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return enqueueWrite(() => db.$transaction(fn))
}

// Import db at the bottom to avoid circular dependency
import { db } from '@/lib/db'
