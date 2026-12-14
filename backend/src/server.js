import express from 'express'
import http from 'http'
import cors from 'cors'
import dotenv from 'dotenv'
import os from 'os'

import { pool } from './db.js'
import { setupSocketServer } from './socket.js'

import authRoutes from './routes/auth.js'
import friendsRoutes from './routes/friends.js'
import messagesRoutes from './routes/messages.js'
import uploadRoutes, { downloadRoutes } from './routes/upload.js'

dotenv.config()

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a new random value of at least 32 characters')
}
if (process.env.NODE_ENV === 'production' && !process.env.GOOGLE_CLIENT_ID) {
  throw new Error('GOOGLE_CLIENT_ID is required in production')
}

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
if (process.env.NODE_ENV === 'production' && (!allowedOrigins.length || allowedOrigins.includes('*'))) {
  throw new Error('CORS_ORIGIN must list explicit origins in production')
}

const app = express()
// ALB appends the actual client IP as the rightmost X-Forwarded-For value.
app.set('trust proxy', 1)
const server = http.createServer(app)
const PORT = process.env.PORT || 5000

// Middlewares b?o m?t & CORS linh ho?t, an to�n
app.use((req, res, next) => {
  res.setHeader('X-Backend-Host', os.hostname())
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || (process.env.NODE_ENV !== 'production' && allowedOrigins.includes('*'))) {
        return callback(null, true)
      }
      callback(new Error('Origin not allowed'))
    },
    credentials: true,
  })
)
app.use(express.json({ limit: '25mb' }))
app.use(express.urlencoded({ extended: true, limit: '25mb' }))

// Ph?c v? t?p tinh trong uploads k�m HTTP Security Headers ch?ng XSS
app.use('/uploads', downloadRoutes)

// ===========================================================================
// Liveness is for ALB/ASG. A shared RDS outage must not cause every EC2 node
// to be replaced at once. Readiness is for deployment and database checks.
// ===========================================================================
app.get('/live', (req, res) => res.status(200).json({ status: 'UP' }))

const checkReadiness = async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.status(200).json({ status: 'UP', database: 'CONNECTED' })
  } catch (err) {
    console.error('Readiness check failed:', err.message)
    res.status(503).json({ status: 'DOWN', database: 'DISCONNECTED' })
  }
}
app.get('/ready', checkReadiness)
app.get('/health', checkReadiness)

// D?nh tuy?n API
app.use('/api/auth', authRoutes)
app.use('/api/friends', friendsRoutes)
app.use('/api/messages', messagesRoutes)
app.use('/api/upload', uploadRoutes)

// Trang g?c ki?m tra
app.get('/', (req, res) => {
  res.json({
    name: 'CloudChat Distributed Backend API',
    version: '1.0.0',
    serverNode: os.hostname(),
    status: 'Running',
  })
})

// Kh?i t?o WebSocket Realtime Server
setupSocketServer(server, allowedOrigins)

// Kh?i ch?y m�y ch?
server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`)
  console.log(` CloudChat Backend is running on port: ${PORT}`)
  console.log(` Machine Hostname: ${os.hostname()}`)
  console.log(` Liveness: http://localhost:${PORT}/live`)
  console.log(` Readiness: http://localhost:${PORT}/ready`)
  console.log(` Environment: ${process.env.NODE_ENV || 'development'}`)
  console.log(`=======================================================`)
})

