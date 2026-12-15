// Run on the CloudChat bootstrap EC2 only after approval of disposable test data.
// Secrets and tokens stay in memory. Cleanup is restricted to this run's IDs.
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

if (!process.argv.includes('--execute-and-cleanup')) {
  console.error('Requires --execute-and-cleanup after approval of test data creation and removal.')
  process.exit(2)
}

const { default: pg } = await import('pg')
const { S3Client, HeadObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3')

const origin = 'https://origin-chat.mahira.top'
const secret = (id) => JSON.parse(execFileSync('/usr/local/bin/aws', [
  'secretsmanager', 'get-secret-value', '--region', 'us-east-1',
  '--secret-id', id, '--query', 'SecretString', '--output', 'text',
], { encoding: 'utf8' }))
const db = secret('cloudchat/app/database')
const config = secret('cloudchat/app/config')
const pool = new pg.Pool({
  host: db.host, port: db.port, user: db.username, password: db.password,
  database: db.dbname,
  ssl: { ca: readFileSync('/etc/cloudchat-staging/rds-ca.pem'), rejectUnauthorized: true },
})
const s3 = new S3Client({ region: 'us-east-1' })
const run = randomBytes(8).toString('hex')
const emails = [`e2e_${run}_a@example.invalid`, `e2e_${run}_b@example.invalid`]
const password = randomBytes(24).toString('base64url')
let objectKey
let socket
let failed = false

async function api(path, { token, method = 'GET', body } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch(origin + path, {
    method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw Error(`${method} ${path}: HTTP ${response.status}`)
  return response.json()
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(origin.replace('https:', 'wss:') + '/socket.io/?EIO=4&transport=websocket')
    socket = ws
    const timer = setTimeout(() => reject(Error('Socket connection timeout')), 20000)
    ws.addEventListener('error', () => { clearTimeout(timer); reject(Error('WebSocket error')) })
    ws.addEventListener('message', (event) => {
      const packet = String(event.data)
      if (packet.startsWith('0')) ws.send('40' + JSON.stringify({ token }))
      if (packet === '2') ws.send('3')
      if (packet.startsWith('40')) { clearTimeout(timer); resolve(ws) }
      if (packet.startsWith('44')) { clearTimeout(timer); reject(Error('Socket authentication failed')) }
    })
  })
}

try {
  const users = []
  for (let i = 0; i < emails.length; i++) {
    users.push(await api('/api/auth/register', {
      method: 'POST',
      body: { email: emails[i], password, username: `e2e_${run}_${i}`, display_name: 'Staging E2E' },
    }))
  }
  const [a, b] = users
  const login = await api('/api/auth/login', { method: 'POST', body: { login: emails[0], password } })
  await api('/api/auth/me', { token: login.token })
  const request = await api('/api/friends/request', {
    token: a.token, method: 'POST', body: { targetUserId: b.user.id },
  })
  await api('/api/friends/accept/' + request.request.id, { token: b.token, method: 'PUT' })
  const ws = await connectSocket(b.token)
  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Message event timeout')), 20000)
    ws.addEventListener('message', (event) => {
      const packet = String(event.data)
      if (packet === '2') ws.send('3')
      if (packet.startsWith('42')) {
        const [name, message] = JSON.parse(packet.slice(2))
        if (name === 'new_message' && message.content === `e2e-${run}`) {
          clearTimeout(timer); resolve()
        }
      }
    })
  })
  const sent = await api('/api/messages', {
    token: a.token, method: 'POST', body: { receiverId: b.user.id, content: `e2e-${run}` },
  })
  await received
  console.log('Authenticated login, friendship, message and WebSocket delivery passed.')
  const form = new FormData()
  const bytes = Buffer.from(`CloudChat E2E ${run}`)
  form.append('file', new Blob([bytes], { type: 'text/plain' }), 'probe.txt')
  const uploaded = await api('/api/upload', { token: a.token, method: 'POST', body: form })
  const key = new URL(uploaded.url).pathname.split('/').pop()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.txt$/i.test(key)) {
    throw Error('Unexpected object key; manual cleanup may be needed')
  }
  objectKey = key
  const download = await fetch(origin + '/uploads/' + objectKey, { signal: AbortSignal.timeout(20000) })
  if (!download.ok || !Buffer.from(await download.arrayBuffer()).equals(bytes)) throw Error('Download mismatch')
  console.log('Application S3 upload and download passed.')
  console.log('ALB may route both clients to the same target; this test alone does not prove cross-node socket delivery.')
} catch (error) {
  failed = true
  console.error('E2E failed:', error.message)
} finally {
  socket?.close()
  try {
    // Resolve exact random test emails even if a registration response was lost.
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const rows = await client.query('SELECT id FROM users WHERE email = ANY($1::text[])', [emails])
      const ids = rows.rows.map(row => row.id)
      await client.query('DELETE FROM messages WHERE sender_id = ANY($1::uuid[]) AND receiver_id = ANY($1::uuid[])', [ids])
      await client.query('DELETE FROM users WHERE id = ANY($1::uuid[]) AND email = ANY($2::text[])', [ids, emails])
      await client.query('COMMIT')
      console.log('Disposable database records removed:', ids.length)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally { client.release() }
  } catch (error) {
    failed = true
    console.error('Database cleanup failed for test run', run, error.message)
  }
  if (objectKey) {
    try {
      const head = await s3.send(new HeadObjectCommand({ Bucket: config.S3_UPLOAD_BUCKET, Key: objectKey }))
      await s3.send(new DeleteObjectCommand({
        Bucket: config.S3_UPLOAD_BUCKET, Key: objectKey,
        ...(head.VersionId ? { VersionId: head.VersionId } : {}),
      }))
      console.log('Disposable S3 object version removed.')
    } catch (error) {
      failed = true
      console.error('S3 cleanup failed for test key', objectKey, error.message)
    }
  }
  await pool.end()
  s3.destroy()
}
if (failed) process.exitCode = 1
