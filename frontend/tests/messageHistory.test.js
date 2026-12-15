import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  normalizeId,
  isSameId,
  resolveConversationChatId,
  isMessageForConversation,
  applyRealtimeMessage,
  mergeBackgroundOptimisticMessages,
  mergeHistoryWithEvents,
} from '../src/messageHistory.js'

test('keeps a new socket message that arrived during a history request', () => {
  const old = { id: '1', created_at: '2026-12-15T10:00:00Z' }
  const fresh = { id: '2', created_at: '2026-12-15T10:00:01Z' }
  const events = new Map([['2', { chatId: 'friend', message: fresh }]])
  assert.deepEqual(mergeHistoryWithEvents([old], events, new Set(), 'friend'), [old, fresh])
})

test('does not duplicate messages or mix chats', () => {
  const message = { id: '1', created_at: '2026-12-15T10:00:00Z' }
  const events = new Map([
    ['1', { chatId: 'a', message }],
    ['2', { chatId: 'b', message: { id: '2' } }],
  ])
  assert.deepEqual(mergeHistoryWithEvents([message], events, new Set(), 'a'), [message])
})

test('does not restore old events from before the request', () => {
  const events = new Map([['1', { chatId: 'a', message: { id: '1' } }]])
  assert.deepEqual(mergeHistoryWithEvents([], events, new Set(['1']), 'a'), [])
})

test('preserves newer socket message even if knownIds recorded it right before history started', () => {
  const old = { id: '1', created_at: '2026-12-15T10:00:00Z' }
  const justArrived = { id: '2', created_at: '2026-12-15T10:00:05Z' }
  const events = new Map([['2', { chatId: 'FRIEND-UUID', message: justArrived }]])
  const merged = mergeHistoryWithEvents([old], events, new Set(['2']), 'friend-uuid')
  assert.deepEqual(merged, [old, justArrived])
})

test('normalizes UUID case and whitespace across routing helpers', () => {
  const me = '  AAAAAAAA-1111-2222-3333-444444444444 '
  const peer = 'bbbbbbbb-1111-2222-3333-444444444444'
  const msg = {
    id: 'MSG-1',
    sender_id: peer.toUpperCase(),
    receiver_id: me.trim().toLowerCase(),
    group_id: null,
  }
  assert.equal(normalizeId(me), 'aaaaaaaa-1111-2222-3333-444444444444')
  assert.equal(isSameId(peer.toUpperCase(), peer), true)
  assert.equal(resolveConversationChatId(msg, me), peer)
  assert.equal(isMessageForConversation(msg, { id: ` ${peer.toUpperCase()} `, is_group: false }, me), true)
  assert.equal(isMessageForConversation(msg, { id: 'other-user', is_group: false }, me), false)
})

test('delivers 10 consecutive realtime messages in order without loss or duplication', () => {
  let state = []
  for (let i = 1; i <= 10; i++) {
    const incoming = {
      id: `msg-${i}`,
      sender_id: 'user-b',
      receiver_id: 'user-a',
      content: `hello ${i}`,
      created_at: `2026-12-15T10:00:${String(i).padStart(2, '0')}Z`,
    }
    state = applyRealtimeMessage(state, incoming)
    // Simulate duplicate delivery / HTTP confirm race on same ID
    state = applyRealtimeMessage(state, { ...incoming, is_read: true })
  }
  assert.equal(state.length, 10)
  assert.deepEqual(
    state.map((m) => m.id),
    ['msg-1', 'msg-2', 'msg-3', 'msg-4', 'msg-5', 'msg-6', 'msg-7', 'msg-8', 'msg-9', 'msg-10']
  )
  assert.equal(state[9].is_read, true)
})

test('does not delete duplicate optimistic messages or peer messages with same content', () => {
  const opt1 = { id: 'temp_1', sender_id: 'me', receiver_id: 'peer', content: 'ok', is_optimistic: true, created_at: '2026-12-15T10:00:01Z' }
  const opt2 = { id: 'temp_2', sender_id: 'me', receiver_id: 'peer', content: 'ok', is_optimistic: true, created_at: '2026-12-15T10:00:02Z' }
  let state = [opt1, opt2]

  // Peer also says "ok" while my two optimistic "ok"s are still in flight -> must NOT drop opt1 or opt2
  const fromPeer = { id: 'srv-peer', sender_id: 'peer', receiver_id: 'me', content: 'ok', created_at: '2026-12-15T10:00:03Z' }
  state = applyRealtimeMessage(state, fromPeer)
  assert.deepEqual(state.map((m) => m.id), ['temp_1', 'temp_2', 'srv-peer'])

  // First of my two "ok"s confirms -> replaces ONLY opt1, keeps opt2
  const mine1 = { id: 'srv-me-1', sender_id: 'me', receiver_id: 'peer', content: 'ok', created_at: '2026-12-15T10:00:01.500Z' }
  state = applyRealtimeMessage(state, mine1)
  assert.equal(state.some((m) => m.id === 'temp_2'), true)
  assert.equal(state.some((m) => m.id === 'srv-me-1'), true)
  assert.equal(state.some((m) => m.id === 'temp_1'), false)

  // Second of my "ok"s confirms -> replaces opt2 cleanly
  const mine2 = { id: 'srv-me-2', sender_id: 'me', receiver_id: 'peer', content: 'ok', created_at: '2026-12-15T10:00:02.500Z' }
  state = applyRealtimeMessage(state, mine2)
  assert.deepEqual(state.map((m) => m.id), ['srv-me-1', 'srv-me-2', 'srv-peer'])
})

test('preserves in-flight duplicate optimistic messages during background history sync', () => {
  const srvOld = { id: 'old-1', sender_id: 'me', content: 'ok', created_at: '2026-12-15T09:00:00Z' }
  const srvConfirmed = { id: 'new-1', sender_id: 'me', content: 'ok', created_at: '2026-12-15T10:00:01Z' }
  const opt1 = { id: 'temp_1', sender_id: 'me', content: 'ok', is_optimistic: true, created_at: '2026-12-15T10:00:01Z' }
  const opt2 = { id: 'temp_2', sender_id: 'me', content: 'ok', is_optimistic: true, created_at: '2026-12-15T10:00:02Z' }
  const merged = mergeBackgroundOptimisticMessages([srvOld, srvConfirmed], [srvOld, opt1, opt2])
  assert.deepEqual(merged.map((m) => m.id), ['old-1', 'new-1', 'temp_2'])
})

test('chatClient.channel binds new_message only once across INSERT/DELETE/UPDATE and cleans up cleanly', async () => {
  const store = new Map([['cloudchat_token', 'test-token-for-unit']])
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }

  const { initSocket, disconnectSocket } = await import('../src/api.js')
  const { chatClient } = await import('../src/chatClient.js')

  const sock = initSocket('test-token-for-unit')
  assert.ok(sock instanceof EventEmitter || typeof sock.on === 'function')

  let insertCount = 0
  let updateCount = 0
  const ch = chatClient
    .channel('cloudchat-messages-realtime')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => { insertCount += 1 })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, () => {})
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, () => { updateCount += 1 })
    .subscribe()

  assert.equal(sock.listeners('new_message').length, 1)
  assert.equal(sock.listeners('message_revoked').length, 1)

  // Verify invoking socket listeners once triggers INSERT once and UPDATE once
  sock.listeners('new_message').forEach((fn) => fn({ id: 'm1', content: 'hi' }))
  sock.listeners('message_revoked').forEach((fn) => fn({ id: 'm1', content: '__REVOKED__' }))
  assert.equal(insertCount, 1)
  assert.equal(updateCount, 1)

  chatClient.removeChannel(ch)
  assert.equal(sock.listeners('new_message').length, 0)
  assert.equal(sock.listeners('message_revoked').length, 0)

  disconnectSocket()
})
