/**
 * Write primitives for the profile user patch layer.
 *
 * Every mutation of the managed block goes through `withPatchLock` so a
 * read-check-write cycle cannot interleave with another request in this Host
 * process. Writes are atomic (temporary file + fsync + rename) and keep one
 * recovery copy of the previous patch next to it. The backup is never read as
 * a source of truth; the managed block in the patch file remains the only one.
 */
import { open, readFile, rename as fsRename, rm } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'

const queues = new Map()

function lockKeyOf(path) {
  const absolute = resolve(path)
  return process.platform === 'win32' ? absolute.toLowerCase() : absolute
}

/** Run `fn` exclusively for one patch path, in arrival order. */
export function withPatchLock(path, fn) {
  if (typeof fn !== 'function') throw new TypeError('withPatchLock requires a function')
  const key = lockKeyOf(path)
  const previous = queues.get(key) ?? Promise.resolve()
  let release
  const gate = new Promise((resolveGate) => { release = resolveGate })
  const tail = previous.then(() => gate, () => gate)
  queues.set(key, tail)
  return previous.then(async () => {
    try {
      return await fn()
    } finally {
      release()
      if (queues.get(key) === tail) queues.delete(key)
    }
  })
}

/** The single recovery copy kept beside the patch. */
export function backupPathOf(path) {
  return `${path}.preset-builder.bak`
}

/** Delays between rename attempts; the sum (~1.6s) bounds the retry window. */
export const RENAME_RETRY_DELAYS_MS = Object.freeze([10, 25, 50, 100, 200, 400, 800])
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'])

function defaultSleep(ms) {
  return new Promise((resolveWait) => { setTimeout(resolveWait, ms) })
}

/**
 * Rename `from` to `to`, retrying only the rename step on transient sharing
 * errors (Windows EPERM/EACCES/EBUSY/ENOTEMPTY). The caller writes and fsyncs
 * the temporary file once before this runs, so retries never rewrite content.
 */
export async function renameWithRetry(from, to, {
  rename = fsRename,
  sleep = defaultSleep,
  delays = RENAME_RETRY_DELAYS_MS,
} = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(from, to)
      return
    } catch (error) {
      if (!RETRYABLE_RENAME_CODES.has(error?.code) || attempt >= delays.length) throw error
      await sleep(delays[attempt])
    }
  }
}

/**
 * Write the temporary file once (write + fsync + close), then rename it into
 * place with bounded retries. `rename` and `sleep` are injectable for tests.
 */
export async function atomicWriteFile(path, text, mode = 0o600, {
  rename,
  sleep,
  delays,
} = {}) {
  const suffix = `${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`
  const temporary = join(dirname(path), `.${basename(path)}.${suffix}.tmp`)
  let handle
  try {
    handle = await open(temporary, 'wx', mode)
    await handle.writeFile(text, { encoding: 'utf8' })
    await handle.sync()
    await handle.close()
    handle = undefined
    await renameWithRetry(temporary, path, { rename, sleep, delays })
  } catch (error) {
    if (handle !== undefined) await handle.close().catch(() => {})
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

/**
 * Atomically replace `path` with `text`. Before overwriting, the current
 * bytes are saved to `backupPathOf(path)` (one generation, overwritten on
 * each write). Pass `backup: false` only for a rollback restore, so the copy
 * of the pre-change patch survives.
 */
export async function writePatchAtomic(path, text, { backup = true, mode = 0o600, rename, sleep, delays } = {}) {
  if (backup) {
    let previous
    try {
      previous = await readFile(path, 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
    if (previous !== undefined) await atomicWriteFile(backupPathOf(path), previous, mode, { rename, sleep, delays })
  }
  await atomicWriteFile(path, text, mode, { rename, sleep, delays })
}
