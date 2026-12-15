import test from 'node:test'
import assert from 'node:assert/strict'

test('sending a direct message checks permissions before broadcasting', async () => {
  process.env.JWT_SECRET = 'test-only-secret-at-least-32-characters'
  const { pool } = await import('../src/db.js')
  const { default: messages } = await import('../src/routes/messages.js')
  const sender = '00000000-0000-4000-8000-000000000001'
  const receiver = '00000000-0000-4000-8000-000000000002'
  let checks = { target_exists: true, blocked: false, can_message: true }
  const queries = []
  const originalQuery = pool.query
  pool.query = async (sql, params) => {
    queries.push({ sql, params })
    if (sql.startsWith('SELECT id, username, email')) {
      return { rows: [{ id: sender, username: 'sender', display_name: 'Sender', avatar_url: null }] }
    }
    if (sql.includes('WITH target AS')) {
      const row = { ...checks }
      if (checks.target_exists && !checks.blocked && checks.can_message) {
        Object.assign(row, { id: 'message-id', sender_id: sender, receiver_id: receiver, content: params[2] })
      }
      return { rows: [row] }
    }
    return { rows: [] }
  }
  const handler = messages.stack.find((layer) => layer.route?.path === '/' && layer.route.methods.post)
    .route.stack.at(-1).handle
  try {
    const send = async () => {
      const result = { statusCode: 200, body: null }
      const res = {
        status(code) { result.statusCode = code; return this },
        json(body) { result.body = body; return this },
      }
      await handler({
        user: { id: sender, username: 'sender', display_name: 'Sender' },
        body: { receiverId: receiver, content: ' hello ' },
      }, res)
      return result
    }
    const response = await send()
    assert.equal(response.statusCode, 201)
    assert.equal(response.body.message.content, 'hello')
    assert.equal(queries.filter(({ sql }) => sql.includes('WITH target AS')).length, 1)
    assert.ok(queries.some(({ sql, params }) => sql.includes('pg_notify') && params[0] === 'new_message'))
    for (const [state, status] of [
      [{ target_exists: false, blocked: false, can_message: false }, 404],
      [{ target_exists: true, blocked: true, can_message: true }, 403],
      [{ target_exists: true, blocked: false, can_message: false }, 403],
    ]) {
      checks = state
      queries.length = 0
      assert.equal((await send()).statusCode, status)
      assert.ok(!queries.some(({ sql }) => sql.includes('pg_notify')))
    }
  } finally {
    pool.query = originalQuery
  }
})
