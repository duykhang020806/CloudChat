import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pool } from '../src/db.js'

const migrationsDirectory = fileURLToPath(new URL('../migrations/', import.meta.url))
const client = await pool.connect()

try {
  await client.query('BEGIN')
  await client.query("SELECT pg_advisory_xact_lock(hashtext('cloudchat:migrations'))")
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)

  const files = (await fs.readdir(migrationsDirectory))
    .filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
    .sort()

  for (const version of files) {
    const sql = await fs.readFile(new URL(`../migrations/${version}`, import.meta.url), 'utf8')
    const checksum = crypto.createHash('sha256').update(sql).digest('hex')
    const existing = await client.query('SELECT checksum FROM schema_migrations WHERE version = $1', [version])
    if (existing.rowCount) {
      if (existing.rows[0].checksum !== checksum) {
        throw new Error(`Migration ${version} changed after it was applied`)
      }
      continue
    }
    await client.query(sql)
    await client.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [version, checksum])
    console.log(`Applied migration ${version}`)
  }

  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK')
  console.error('Migration failed:', error.message)
  process.exitCode = 1
} finally {
  client.release()
  await pool.end()
}
