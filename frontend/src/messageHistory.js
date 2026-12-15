// Preserve messages received while a history request was in flight.
export function mergeHistoryWithEvents(history, events, knownIds, chatId) {
  const result = [...history]
  const ids = new Set(result.map((message) => String(message.id)))
  for (const [id, event] of events) {
    if (!knownIds.has(id) && event.chatId === String(chatId) && !ids.has(id)) {
      result.push(event.message)
      ids.add(id)
    }
  }
  if (result.length !== history.length) {
    result.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  }
  return result
}
