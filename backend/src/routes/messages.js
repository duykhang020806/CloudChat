import express from 'express'
import { pool, broadcastNotification } from '../db.js'
import { authenticateToken } from '../middleware/auth.js'

const router = express.Router()

const isValidUuid = (val) =>
  typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim())

// 1. Tải lịch sử tin nhắn 1-1
router.get('/', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id
    const { receiverId, limit = 50, before } = req.query

    if (!receiverId || !isValidUuid(receiverId)) {
      return res.status(400).json({ error: 'Cần cung cấp receiverId hợp lệ' })
    }

    let query = `
      SELECT m.id, m.sender_id, m.receiver_id, m.content, m.is_read, m.reply_to_id, m.created_at,
             u.username as sender_username, u.display_name as sender_name, u.avatar_url as sender_avatar
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE ((m.sender_id = $1 AND m.receiver_id = $2)
         OR (m.sender_id = $2 AND m.receiver_id = $1))
        AND m.group_id IS NULL
    `
    const params = [currentUserId, receiverId]

    if (before && !Number.isNaN(Date.parse(String(before)))) {
      params.push(before)
      query += ` AND m.created_at < $${params.length}`
    } else if (before) {
      return res.status(400).json({ error: 'Thời điểm phân trang không hợp lệ' })
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200)
    params.push(safeLimit)
    query += ` ORDER BY m.created_at DESC LIMIT $${params.length}`

    const result = await pool.query(query, params)

    // Đảo ngược lại để theo thứ tự từ cũ tới mới (ASC) cho giao diện chat
    const messages = result.rows.reverse()

    res.json({ messages })
  } catch (err) {
    console.error('Get messages error:', err)
    res.status(500).json({ error: 'Lỗi tải tin nhắn' })
  }
})

// 2. Gửi tin nhắn mới
router.post('/', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id
    const { receiverId, content, replyToId } = req.body

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Nội dung tin nhắn không được để trống' })
    }

    if (!receiverId || !isValidUuid(receiverId)) {
      return res.status(400).json({ error: 'Cần chỉ định người nhận hợp lệ' })
    }

    if (String(receiverId) === String(currentUserId)) {
      return res.status(400).json({ error: 'Không thể tự gửi tin nhắn cho chính mình' })
    }

    // Validate the destination and insert in one database round trip.
    let safeReplyToId = null
    if (typeof replyToId === 'string' && isValidUuid(replyToId)) {
      safeReplyToId = replyToId.trim()
    }

    const result = await pool.query(
      `WITH target AS (
         SELECT id, username FROM users WHERE id = $2
       ), checks AS (
         SELECT EXISTS (SELECT 1 FROM target) AS target_exists,
                EXISTS (
                  SELECT 1 FROM user_blocks
                  WHERE (blocker_id = $1 AND blocked_id = $2)
                     OR (blocker_id = $2 AND blocked_id = $1)
                ) AS blocked,
                (EXISTS (SELECT 1 FROM target WHERE username = 'cloudchat') OR EXISTS (
                  SELECT 1 FROM friendships
                  WHERE ((user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1))
                    AND status = 'accepted'
                )) AS can_message
       ), inserted AS (
         INSERT INTO messages (sender_id, receiver_id, group_id, content, reply_to_id)
         SELECT $1::uuid, $2::uuid, NULL::uuid, $3::text, $4::uuid FROM checks
         WHERE target_exists AND NOT blocked AND can_message
         RETURNING *
       )
       SELECT checks.target_exists, checks.blocked, checks.can_message, inserted.*
       FROM checks LEFT JOIN inserted ON true`,
      [currentUserId, receiverId, content.trim(), safeReplyToId]
    )
    const { target_exists, blocked, can_message, ...rawMsg } = result.rows[0]
    if (!target_exists) return res.status(404).json({ error: 'Người nhận không tồn tại' })
    if (blocked) return res.status(403).json({ error: 'Không thể gửi tin nhắn do tài khoản đã bị chặn' })
    if (!can_message) return res.status(403).json({ error: 'Cần kết bạn trước khi gửi tin nhắn' })

    const fullMessage = {
      ...rawMsg,
      sender_username: req.user.username,
      sender_name: req.user.display_name,
      sender_avatar: req.user.avatar_url,
    }

    broadcastNotification('new_message', fullMessage)

    // Cập nhật người gửi đang online và thời gian hoạt động mới nhất
    pool.query(
      'UPDATE users SET is_online = true, last_seen = CURRENT_TIMESTAMP WHERE id = $1',
      [currentUserId]
    ).catch(() => {})
    broadcastNotification('user_status', { userId: currentUserId, isOnline: true, lastSeen: new Date().toISOString() })

    res.status(201).json({ message: fullMessage })
  } catch (err) {
    console.error('Send message error:', err)
    res.status(500).json({ error: 'Lỗi gửi tin nhắn' })
  }
})

// 3. Thu hồi / Xóa tin nhắn
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const messageId = req.params.id
    const currentUserId = req.user.id

    // Kiểm tra tin nhắn có phải do người này gửi không
    const msgQuery = await pool.query('SELECT * FROM messages WHERE id = $1', [messageId])
    if (msgQuery.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy tin nhắn' })
    }

    const msg = msgQuery.rows[0]
    if (String(msg.sender_id) !== String(currentUserId)) {
      return res.status(403).json({ error: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình' })
    }

    // Đánh dấu thu hồi
    const updateResult = await pool.query(
      `UPDATE messages SET content = '__REVOKED__' WHERE id = $1 RETURNING *`,
      [messageId]
    )

    const revokedMsg = updateResult.rows[0]
    broadcastNotification('message_revoked', {
      id: revokedMsg.id,
      receiver_id: revokedMsg.receiver_id,
      content: '__REVOKED__',
    })

    res.json({ message: 'Đã thu hồi tin nhắn', messageData: revokedMsg })
  } catch (err) {
    res.status(500).json({ error: 'Lỗi thu hồi tin nhắn' })
  }
})

// 4. Đánh dấu đã đọc
router.put('/read', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id
    const { messageIds, senderId } = req.body

    if (Array.isArray(messageIds) && messageIds.length > 0) {
      await pool.query(
        'UPDATE messages SET is_read = true WHERE id = ANY($1) AND receiver_id = $2',
        [messageIds, currentUserId]
      )
    } else if (senderId) {
      await pool.query(
        'UPDATE messages SET is_read = true WHERE sender_id = $1 AND receiver_id = $2 AND is_read = false',
        [senderId, currentUserId]
      )
    }

    res.json({ message: 'Đã đánh dấu đã đọc' })
  } catch (err) {
    res.status(500).json({ error: 'Lỗi cập nhật trạng thái đọc' })
  }
})

export default router

