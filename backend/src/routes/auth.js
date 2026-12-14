import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'
import { pool, broadcastNotification } from '../db.js'
import { authenticateToken } from '../middleware/auth.js'

const router = express.Router()

// Ch?ng Brute-Force / Spam dang nh?p & dang ky (t?i da 25 l?n / 5 ph�t tr�n m?i IP)
const authAttemptTracker = new Map()
const rateLimitAuth = (req, res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown'
  const now = Date.now()
  const windowMs = 5 * 60 * 1000
  const record = authAttemptTracker.get(ip)
  if (!record || now - record.start > windowMs) {
    authAttemptTracker.set(ip, { count: 1, start: now })
    return next()
  }
  record.count += 1
  if (record.count > 25) {
    return res.status(429).json({ error: 'Qu� nhi?u y�u c?u x�c th?c. Vui l�ng th? l?i sau �t ph�t.' })
  }
  next()
}

// H�m sinh JWT token (th?i h?n 30 ng�y, thu?t to�n HS256 chu?n)
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '30d' }
  )
}

// 1. Dang ky t�i kho?n
router.post('/register', rateLimitAuth, async (req, res) => {
  try {
    const { email, password, display_name } = req.body
    let { username } = req.body

    if (!email || !password) {
      return res.status(400).json({ error: 'Vui l�ng cung c?p d?y d? email v� m?t kh?u' })
    }

    const cleanEmail = email.toLowerCase().trim()

    // 1. Ki?m tra d?nh d?ng Email theo chu?n RFC
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ error: 'D?a ch? email kh�ng d�ng d?nh d?ng h?p l?' })
    }

    // 2. Chu?n h�a ho?c t? d?ng sinh Username an to�n t? email
    let cleanUsername = (username || cleanEmail.split('@')[0]).toLowerCase().trim()
    // N?u username truy?n v�o ch?a @ (do client truy?n nh?m email) ho?c ch?a ky t? d?c bi?t -> l�m s?ch
    if (cleanUsername.includes('@') || !/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      cleanUsername = cleanUsername.split('@')[0].replace(/[^a-z0-9_]/g, '')
    }
    if (cleanUsername.length < 3) {
      cleanUsername = 'user_' + Math.floor(1000 + Math.random() * 9000)
    }
    if (cleanUsername.length > 30) {
      cleanUsername = cleanUsername.slice(0, 30)
    }

    // 3. Ki?m tra d? d�i m?t kh?u (t?i thi?u 6 ky t?)
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'M?t kh?u ph?i c� d? d�i t?i thi?u t? 6 ky t? tr? l�n' })
    }

    // Ki?m tra email da t?n t?i chua
    const existingEmail = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [cleanEmail]
    )
    if (existingEmail.rows.length > 0) {
      return res.status(400).json({ error: 'Email n�y da du?c s? d?ng' })
    }

    // Ki?m tra username da t?n t?i chua, n?u tr�ng th� t? d?ng th�m s? ng?u nhi�n duy nh?t
    let finalUsername = cleanUsername
    const existingUname = await pool.query(
      'SELECT id FROM users WHERE username = $1',
      [finalUsername]
    )
    if (existingUname.rows.length > 0) {
      finalUsername = `${cleanUsername.slice(0, 24)}_${Math.floor(100 + Math.random() * 900)}`
    }

    // Hash m?t kh?u
    const salt = await bcrypt.genSalt(10)
    const passwordHash = await bcrypt.hash(password, salt)

    const finalDisplayName = display_name?.trim() || cleanUsername

    // Ch�n ngu?i d�ng v�o CSDL
    const result = await pool.query(
      `INSERT INTO users (email, username, password_hash, display_name, is_online, last_seen)
       VALUES ($1, $2, $3, $4, true, CURRENT_TIMESTAMP)
       RETURNING id, email, username, display_name, avatar_url, bio, gender, dob, is_online, last_seen, is_verified, created_at`,
      [cleanEmail, finalUsername, passwordHash, finalDisplayName]
    )

    const newUser = result.rows[0]
    const token = generateToken(newUser)

    res.status(201).json({
      user: newUser,
      token,
      message: 'Dang ky t�i kho?n th�nh c�ng',
    })
  } catch (err) {
    console.error('Register error:', err)
    res.status(500).json({ error: 'L?i m�y ch? khi dang ky t�i kho?n' })
  }
})

// 2. Dang nh?p t�i kho?n
router.post('/login', rateLimitAuth, async (req, res) => {
  try {
    const { login, password } = req.body // login c� th? l� email ho?c username

    if (!login || !password) {
      return res.status(400).json({ error: 'Vui l�ng nh?p t�i kho?n (email/username) v� m?t kh?u' })
    }

    const cleanLogin = login.toLowerCase().trim()

    const result = await pool.query(
      `SELECT * FROM users WHERE email = $1 OR username = $1`,
      [cleanLogin]
    )

    // Th�ng b�o l?i chung th?ng nh?t d? ch?ng t?n c�ng d� qu�t t�i kho?n (Username Enumeration)
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'T�i kho?n ho?c m?t kh?u kh�ng ch�nh x�c' })
    }

    const user = result.rows[0]
    const isMatch = await bcrypt.compare(password, user.password_hash)

    if (!isMatch) {
      return res.status(400).json({ error: 'T�i kho?n ho?c m?t kh?u kh�ng ch�nh x�c' })
    }

    // C?p nh?t tr?ng th�i online
    await pool.query(
      'UPDATE users SET is_online = true, last_seen = CURRENT_TIMESTAMP WHERE id = $1',
      [user.id]
    )
    user.is_online = true
    user.last_seen = new Date().toISOString()

    // X�a password_hash tru?c khi tr? v?
    delete user.password_hash

    const token = generateToken(user)

    // Ph�t t�n hi?u User Online cho c�c backend server kh�c
    broadcastNotification('user_status', { userId: user.id, isOnline: true })

    res.json({
      user,
      token,
      message: 'Dang nh?p th�nh c�ng',
    })
  } catch (err) {
    console.error('Login error:', err)
    res.status(500).json({ error: 'L?i m�y ch? khi dang nh?p' })
  }
})

// 2b. Dang nh?p / Dang ky nhanh b?ng Google OAuth
router.post('/google', rateLimitAuth, async (req, res) => {
  try {
    const { credential, access_token } = req.body

    if (!credential && !access_token) {
      return res.status(400).json({ error: 'Thi?u Google credential ho?c access_token' })
    }

    let email = null
    let name = null
    let picture = null

    // 1. X�c th?c ID Token (Google Identity Services)
    const expectedClientId = process.env.GOOGLE_CLIENT_ID
    if (credential) {
      try {
        const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`)
        if (googleRes.ok) {
          const gData = await googleRes.json()
          // X�c th?c audience d? ch?ng gi? m?o token t? ?ng d?ng kh�c
          if (gData.aud === expectedClientId &&
              (!gData.azp || gData.azp === expectedClientId) &&
              (gData.email_verified === true || gData.email_verified === 'true') &&
              gData.email) {
            email = gData.email?.toLowerCase().trim()
            name = gData.name || gData.given_name || email.split('@')[0]
            picture = gData.picture || null
          } else {
            console.warn('[OAuth Warning] Google ID token claims rejected')
          }
        }
      } catch (e) {
        console.warn('Google id_token validation error:', e)
      }
    }

    // 2. Fallback x�c th?c Access Token (Google OAuth 2.0 Popup)
    if (!email && access_token) {
      try {
        const tokenRes = await fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(access_token)}`)
        if (tokenRes.ok) {
          const tokenData = await tokenRes.json()
          const clientMatches = tokenData.azp === expectedClientId &&
            (!tokenData.aud || tokenData.aud === expectedClientId)
          if (clientMatches) {
            const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${access_token}` },
            })
            if (googleRes.ok) {
              const gData = await googleRes.json()
              if ((gData.email_verified === true || gData.email_verified === 'true') && gData.email) {
                email = gData.email.toLowerCase().trim()
                name = gData.name || gData.given_name || email.split('@')[0]
                picture = gData.picture || null
              }
            }
          }
        }
      } catch (e) {
        console.warn('Google access_token validation error:', e)
      }
    }

    if (!email) {
      return res.status(401).json({ error: 'Token Google kh�ng h?p l? ho?c da h?t h?n' })
    }

    // 2. Ki?m tra xem ngu?i d�ng da t?n t?i trong CSDL chua
    let userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email])
    let user = null

    if (userResult.rows.length === 0) {
      // Ngu?i d�ng m?i: T? t?o username duy nh?t
      let baseUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '')
      if (baseUsername.length < 3) baseUsername = 'user_' + Math.floor(Math.random() * 10000)

      let finalUsername = baseUsername
      const checkUname = await pool.query('SELECT id FROM users WHERE username = $1', [finalUsername])
      if (checkUname.rows.length > 0) {
        finalUsername = `${baseUsername}_${Math.floor(Math.random() * 1000)}`
      }

      // T?o password ng?u nhi�n du?c ma h�a cho t�i kho?n OAuth
      const salt = await bcrypt.genSalt(10)
      const randomPassword = randomBytes(32).toString('base64url')
      const passwordHash = await bcrypt.hash(randomPassword, salt)

      const insertRes = await pool.query(
        `INSERT INTO users (email, username, password_hash, display_name, avatar_url, is_online, last_seen, is_verified)
         VALUES ($1, $2, $3, $4, $5, true, CURRENT_TIMESTAMP, false)
         RETURNING id, email, username, display_name, avatar_url, bio, gender, dob, is_online, last_seen, is_verified, created_at`,
        [email, finalUsername, passwordHash, name, picture]
      )
      user = insertRes.rows[0]
    } else {
      user = userResult.rows[0]
      // C?p nh?t tr?ng th�i online v� avatar n?u chua c�
      await pool.query(
        `UPDATE users
         SET is_online = true,
             last_seen = CURRENT_TIMESTAMP,
             avatar_url = COALESCE(avatar_url, $1)
         WHERE id = $2`,
        [picture, user.id]
      )
      user.is_online = true
      user.avatar_url = user.avatar_url || picture
      delete user.password_hash
    }

    // 3. Sinh token JWT c?a CloudChat
    user.provider = 'google'
    user.is_oauth = true
    const token = generateToken(user)
    broadcastNotification('user_status', { userId: user.id, isOnline: true })

    res.json({
      user,
      token,
      message: 'Dang nh?p Google th�nh c�ng',
    })
  } catch (err) {
    console.error('Google Auth error:', err)
    res.status(500).json({ error: 'L?i x�c th?c Google' })
  }
})

// 3. L?y th�ng tin t�i kho?n hi?n t?i (Session check)
router.get('/me', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'UPDATE users SET is_online = true, last_seen = CURRENT_TIMESTAMP WHERE id = $1',
      [req.user.id]
    ).catch(() => {})

    const result = await pool.query(
      `SELECT id, email, username, display_name, avatar_url, bio, gender, dob, is_online, last_seen, is_verified, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Kh�ng t�m th?y th�ng tin t�i kho?n' })
    }

    const u = result.rows[0]
    const isGoogle = Boolean(
      (u.email && u.email.toLowerCase().endsWith('@gmail.com') && u.avatar_url && (u.avatar_url.includes('googleusercontent.com') || u.avatar_url.includes('lh3.google')))
    )
    u.provider = isGoogle ? 'google' : 'email'
    u.is_oauth = isGoogle

    res.json({ user: u })
  } catch (err) {
    res.status(500).json({ error: 'L?i ki?m tra phi�n dang nh?p' })
  }
})

// 4. C?p nh?t h? so c� nh�n & m?t kh?u
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { display_name, bio, avatar_url, gender, dob, password } = req.body

    const safeDisplayName = typeof display_name === 'string' ? display_name.trim().slice(0, 50) : null
    const safeBio = typeof bio === 'string' ? bio.trim().slice(0, 200) : null

    if (password !== undefined && password !== null && password !== '') {
      if (typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: 'M?t kh?u m?i ph?i c� d? d�i t?i thi?u 6 ky t?' })
      }
      const salt = await bcrypt.genSalt(10)
      const passwordHash = await bcrypt.hash(password, salt)
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, req.user.id])
    }

    const result = await pool.query(
      `UPDATE users
       SET display_name = COALESCE($1, display_name),
           bio = COALESCE($2, bio),
           avatar_url = COALESCE($3, avatar_url),
           gender = COALESCE($4, gender),
           dob = COALESCE($5, dob)
       WHERE id = $6
       RETURNING id, email, username, display_name, avatar_url, bio, gender, dob, is_online, last_seen, is_verified, created_at`,
      [safeDisplayName, safeBio, avatar_url ?? null, gender ?? null, dob ?? null, req.user.id]
    )

    const u = result.rows[0]
    if (u) {
      const isGoogle = Boolean(
        u.email && u.email.toLowerCase().endsWith('@gmail.com') && u.avatar_url && (u.avatar_url.includes('googleusercontent.com') || u.avatar_url.includes('lh3.google'))
      )
      u.provider = isGoogle ? 'google' : 'email'
      u.is_oauth = isGoogle
    }

    res.json({ user: u, message: 'C?p nh?t h? so th�nh c�ng' })
  } catch (err) {
    console.error('Update profile error:', err)
    res.status(500).json({ error: 'L?i c?p nh?t h? so' })
  }
})

// 5. Dang xu?t
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'UPDATE users SET is_online = false, last_seen = CURRENT_TIMESTAMP WHERE id = $1',
      [req.user.id]
    )
    broadcastNotification('user_status', { userId: req.user.id, isOnline: false })
    res.json({ message: 'Dang xu?t th�nh c�ng' })
  } catch (err) {
    res.status(500).json({ error: 'L?i dang xu?t' })
  }
})

// 6. T�m ki?m ngu?i d�ng (H? tr? t�m theo username, display_name ho?c email)
router.get('/search', authenticateToken, async (req, res) => {
  try {
    const q = (req.query.q || '').trim()
    if (!q) return res.json({ users: [] })

    const result = await pool.query(
      `SELECT id, username, display_name, avatar_url, bio,
        (is_online IS TRUE AND last_seen IS NOT NULL AND (last_seen >= CURRENT_TIMESTAMP - INTERVAL '150 seconds')) as is_online,
        last_seen, is_verified
       FROM users
       WHERE (username ILIKE $1 OR display_name ILIKE $1 OR email ILIKE $1) AND id != $2
       LIMIT 20`,
      [`%${q}%`, req.user.id]
    )

    res.json({ users: result.rows })
  } catch (err) {
    console.error('Search users error:', err)
    res.status(500).json({ error: 'L?i t�m ki?m ngu?i d�ng' })
  }
})

// 7. L?y danh s�ch profiles theo danh s�ch ID
router.post('/by-ids', authenticateToken, async (req, res) => {
  try {
    const { ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) return res.json({ users: [] })
    const result = await pool.query(
      `SELECT id, email, username, display_name, avatar_url, bio,
        (is_online IS TRUE AND last_seen IS NOT NULL AND (last_seen >= CURRENT_TIMESTAMP - INTERVAL '150 seconds')) as is_online,
        last_seen, is_verified
       FROM users
       WHERE id = ANY($1::uuid[])`,
      [ids]
    )
    res.json({ users: result.rows })
  } catch (err) {
    console.error('Get profiles error:', err)
    res.status(500).json({ error: 'L?i truy v?n th�ng tin ngu?i d�ng' })
  }
})

// 8. Heartbeat d?nh k? gi? tr?ng th�i Online (Dang ho?t d?ng) v� c?p nh?t last_seen
router.post('/heartbeat', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id
    const now = new Date().toISOString()
    await pool.query(
      'UPDATE users SET is_online = true, last_seen = CURRENT_TIMESTAMP WHERE id = $1',
      [currentUserId]
    )
    broadcastNotification('user_status', { userId: currentUserId, isOnline: true, lastSeen: now })
    res.json({ ok: true, is_online: true, last_seen: now })
  } catch (err) {
    res.status(500).json({ error: 'L?i c?p nh?t heartbeat' })
  }
})

export default router

