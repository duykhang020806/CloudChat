export function normalizeId(id) {
  if (id === null || id === undefined) return ''
  return String(id).trim().toLowerCase()
}

export function isSameId(a, b) {
  const na = normalizeId(a)
  const nb = normalizeId(b)
  return Boolean(na && nb && na === nb)
}

export function resolveConversationChatId(msg, currentUserId) {
  if (!msg) return ''
  if (msg.group_id) return normalizeId(msg.group_id)
  if (isSameId(msg.sender_id, currentUserId)) {
    return normalizeId(msg.receiver_id)
  }
  return normalizeId(msg.sender_id)
}

export function isMessageForConversation(msg, activeChat, currentUserId) {
  if (!msg || !activeChat?.id || !currentUserId) return false
  if (activeChat.is_group) {
    return isSameId(msg.group_id, activeChat.id)
  }
  if (msg.group_id) return false
  return (
    (isSameId(msg.sender_id, activeChat.id) && isSameId(msg.receiver_id, currentUserId)) ||
    (isSameId(msg.sender_id, currentUserId) && isSameId(msg.receiver_id, activeChat.id))
  )
}

function compareMessageTime(a, b) {
  const ta = a?.created_at ? new Date(a.created_at).getTime() : 0
  const tb = b?.created_at ? new Date(b.created_at).getTime() : 0
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb
  return 0
}

/**
 * Purely insert or update a single incoming/confirmed message into a message list:
 * - Deduplicates by normalized message ID.
 * - Replaces at most ONE matching in-flight optimistic message from the SAME sender & content.
 * - Preserves chronological order without mutating prevMessages.
 */
export function applyRealtimeMessage(prevMessages, incomingMsg) {
  const prev = Array.isArray(prevMessages) ? prevMessages : []
  if (!incomingMsg) return prev

  const incomingId = normalizeId(incomingMsg.id)
  const existingIdx = incomingId ? prev.findIndex((m) => isSameId(m.id, incomingId)) : -1

  if (existingIdx !== -1) {
    const existing = prev[existingIdx]
    const merged = { ...existing, ...incomingMsg, is_optimistic: false }
    // Keep stable reference if nothing meaningful changed
    if (
      existing.content === merged.content &&
      existing.is_read === merged.is_read &&
      existing.is_optimistic === merged.is_optimistic &&
      existing.created_at === merged.created_at
    ) {
      return prev
    }
    const next = [...prev]
    next[existingIdx] = merged
    return next
  }

  // Match at most ONE oldest optimistic message from the same sender with identical content
  let consumedOptimistic = false
  const filtered = []
  for (const m of prev) {
    if (
      !consumedOptimistic &&
      m?.is_optimistic &&
      m.content === incomingMsg.content &&
      isSameId(m.sender_id, incomingMsg.sender_id)
    ) {
      consumedOptimistic = true
      continue
    }
    filtered.push(m)
  }

  const confirmedMsg = { ...incomingMsg, is_optimistic: false }
  const tail = filtered[filtered.length - 1]
  if (!tail || compareMessageTime(tail, confirmedMsg) <= 0) {
    return [...filtered, confirmedMsg]
  }

  const updated = [...filtered, confirmedMsg]
  updated.sort(compareMessageTime)
  return updated
}

/**
 * Keep in-flight optimistic messages not yet confirmed in serverMessages,
 * counting matches per (sender_id, content) so duplicate text sends are preserved.
 */
export function mergeBackgroundOptimisticMessages(serverMessages, prevMessages) {
  const base = Array.isArray(serverMessages) ? serverMessages : []
  const prev = Array.isArray(prevMessages) ? prevMessages : []
  const optimistic = prev.filter((m) => m?.is_optimistic)
  if (optimistic.length === 0) return base

  const recentServerCounts = new Map()
  const tenSecondsMs = 10000
  const earliestOptTime = optimistic.reduce((min, m) => {
    const t = m.created_at ? new Date(m.created_at).getTime() : Date.now()
    return Math.min(min, Number.isFinite(t) ? t : Date.now())
  }, Infinity)

  for (const srv of base) {
    const t = srv?.created_at ? new Date(srv.created_at).getTime() : 0
    if (t >= earliestOptTime - tenSecondsMs) {
      const key = `${normalizeId(srv?.sender_id)}::${srv?.content ?? ''}`
      recentServerCounts.set(key, (recentServerCounts.get(key) || 0) + 1)
    }
  }

  const keptOptimistic = []
  for (const opt of optimistic) {
    const key = `${normalizeId(opt?.sender_id)}::${opt?.content ?? ''}`
    const matchCount = recentServerCounts.get(key) || 0
    if (matchCount > 0) {
      recentServerCounts.set(key, matchCount - 1)
    } else {
      keptOptimistic.push(opt)
    }
  }

  return keptOptimistic.length > 0 ? [...base, ...keptOptimistic] : base
}

/**
 * Preserve messages received via Socket.IO while a history request was in flight,
 * or events strictly newer than the latest message in the returned server snapshot.
 */
export function mergeHistoryWithEvents(history, events, knownIds, chatId, options = {}) {
  const baseHistory = Array.isArray(history) ? history : []
  const result = []
  const ids = new Set()
  for (const message of baseHistory) {
    const id = normalizeId(message?.id)
    if (id && ids.has(id)) continue
    if (id) ids.add(id)
    result.push(message)
  }

  const targetChatId = normalizeId(chatId)
  let latestHistoryTs = 0
  for (const msg of result) {
    const ts = msg?.created_at ? new Date(msg.created_at).getTime() : 0
    if (Number.isFinite(ts) && ts > latestHistoryTs) latestHistoryTs = ts
  }

  const minCreatedAt = Number(options?.minCreatedAt || 0)

  if (events && typeof events.entries === 'function') {
    for (const [rawId, event] of events) {
      if (!event?.message) continue
      const id = normalizeId(event.message.id || rawId)
      if (!id || ids.has(id)) continue
      if (normalizeId(event.chatId) !== targetChatId) continue

      const msgTs = event.message.created_at ? new Date(event.message.created_at).getTime() : 0
      if (minCreatedAt && Number.isFinite(msgTs) && msgTs <= minCreatedAt) continue

      const known = knownIds && (knownIds.has(rawId) || knownIds.has(id))
      const isNewerThanSnapshot = latestHistoryTs > 0 && Number.isFinite(msgTs) && msgTs > latestHistoryTs

      if (!known || isNewerThanSnapshot) {
        result.push(event.message)
        ids.add(id)
      }
    }
  }

  if (result.length > 1) {
    result.sort(compareMessageTime)
  }
  return result
}
