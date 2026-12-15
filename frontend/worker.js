const ORIGIN = 'https://origin-chat.mahira.top'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isBackend = url.pathname.startsWith('/api') ||
      url.pathname.startsWith('/socket.io') ||
      url.pathname.startsWith('/uploads') ||
      url.pathname === '/health'

    if (!isBackend) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 })
    }

    if (request.method === 'OPTIONS' &&
      (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io'))) {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': url.origin,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, PATCH',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        },
      })
    }

    if (!env.ORIGIN_AUTH_TOKEN) {
      return new Response('Backend configuration unavailable', { status: 503 })
    }

    const headers = new Headers()
    const allowed = new Set([
      'authorization', 'cookie', 'content-type', 'accept', 'origin',
      'x-requested-with', 'range', 'if-none-match', 'if-modified-since',
      'upgrade', 'connection',
    ])
    for (const [name, value] of request.headers) {
      if (allowed.has(name.toLowerCase()) || name.toLowerCase().startsWith('sec-websocket-')) {
        headers.set(name, value)
      }
    }
    headers.set('X-CloudChat-Origin-Auth', env.ORIGIN_AUTH_TOKEN)
    headers.set('X-Forwarded-Proto', 'https')
    const isRead = request.method === 'GET' || request.method === 'HEAD'

    try {
      const response = await fetch(ORIGIN + url.pathname + url.search, {
        method: request.method,
        headers,
        body: isRead ? undefined : request.body,
        redirect: 'manual',
        signal: url.pathname === '/health' ? AbortSignal.timeout(8000) : undefined,
      })
      // Preserve the WebSocket upgrade response and its socket.
      if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') return response

      const responseHeaders = new Headers(response.headers)
      responseHeaders.set('Access-Control-Allow-Origin', url.origin)
      responseHeaders.set('Access-Control-Allow-Credentials', 'true')
      responseHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH')
      responseHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With')
      responseHeaders.set('Access-Control-Expose-Headers', 'X-Backend-Host')
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      })
    } catch {
      // Do not retry writes, which may already have reached the backend.
      return Response.json({ error: 'Backend connection failed' }, { status: 502 })
    }
  },
}
