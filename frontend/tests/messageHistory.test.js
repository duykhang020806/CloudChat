import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeHistoryWithEvents } from '../src/messageHistory.js'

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
