import pg from 'pg'
import dotenv from 'dotenv'
import fs from 'node:fs'

dotenv.config()

const { Pool } = pg

const configuredMax = Number(process.env.DB_POOL_MAX ?? 5)
if (!Number.isInteger(configuredMax) || configuredMax < 1 || configuredMax > 20) {
  throw new Error('DB_POOL_MAX must be an integer between 1 and 20')
}

const connectionConfig = {
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
}

if (process.env.NODE_ENV === 'production' && !process.env.PG_CA_CERT_PATH) {
  throw new Error('PG_CA_CERT_PATH is required in production for verified database TLS')
}

if (process.env.PG_CA_CERT_PATH) {
  const url = new URL(process.env.DATABASE_URL)
  if (['sslmode', 'sslcert', 'sslkey', 'sslrootcert'].some((name) => url.searchParams.has(name))) {
    throw new Error('Remove SSL parameters from DATABASE_URL; use PG_CA_CERT_PATH instead')
  }
  connectionConfig.ssl = {
    ca: fs.readFileSync(process.env.PG_CA_CERT_PATH, 'utf8'),
    rejectUnauthorized: true,
  }
}

// Khởi tạo PostgreSQL Connection Pool
export const pool = new Pool({
  ...connectionConfig,
  max: configuredMax,
  idleTimeoutMillis: 30000,
})

pool.on('connect', () => {
  // console.log('Connected to PostgreSQL Database')
})

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client', err)
})

// Client riêng biệt để lắng nghe sự kiện đồng bộ giữa các Backend Server (PostgreSQL LISTEN)
export const createListenerClient = (channelName, onNotification, onReconnect) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(channelName)) {
    throw new Error('Invalid PostgreSQL channel name')
  }

  let retryDelay = 1000
  let retryTimer
  let reconnecting = false

  const connect = async () => {
    const client = new pg.Client({ ...connectionConfig, keepAlive: true })
    let failed = false
    const scheduleRetry = (err) => {
      if (failed) return
      failed = true
      reconnecting = true
      console.error(`[PostgreSQL LISTEN] ${channelName} disconnected:`, err?.message || 'connection closed')
      client.end().catch(() => {})
      clearTimeout(retryTimer)
      retryTimer = setTimeout(connect, retryDelay)
      retryTimer.unref?.()
      retryDelay = Math.min(retryDelay * 2, 30000)
    }
    client.on('error', scheduleRetry)
    client.on('end', () => scheduleRetry())
    client.on('notification', (msg) => {
      try {
        Promise.resolve(onNotification(JSON.parse(msg.payload))).catch((err) => {
          console.error(`[PostgreSQL LISTEN] ${channelName} callback failed:`, err.message)
        })
      } catch (err) {
        console.error('Failed to parse notification payload', err.message)
      }
    })
    try {
      await client.connect()
      await client.query(`LISTEN ${channelName}`)
      if (failed) return null
      retryDelay = 1000
      console.log(`[PostgreSQL LISTEN] Subscribed to ${channelName}`)
      if (reconnecting) {
        reconnecting = false
        onReconnect?.()
      }
      return client
    } catch (err) {
      scheduleRetry(err)
      return null
    }
  }
  return connect()
}

// Hàm phát tín hiệu đồng bộ cho các server Backend khác (PostgreSQL NOTIFY an toàn chuẩn tham số, vượt giới hạn 8KB cho ảnh/file)
export const broadcastNotification = async (channelName, data) => {
  try {
    let payloadStr = JSON.stringify(data)
    if (Buffer.byteLength(payloadStr, 'utf8') > 7000) {
      if (channelName === 'new_message' && data?.id) {
        payloadStr = JSON.stringify({
          id: data.id,
          sender_id: data.sender_id,
          receiver_id: data.receiver_id,
          _fetchFromDb: true,
        })
      } else {
        return
      }
    }
    await pool.query('SELECT pg_notify($1, $2)', [channelName, payloadStr])
  } catch (err) {
    console.error(`[PostgreSQL NOTIFY] Error broadcasting on channel: ${channelName}`, err.message)
  }
}

