import express from 'express'
import multer from 'multer'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { authenticateToken } from '../middleware/auth.js'

const router = express.Router()
export const downloadRoutes = express.Router()

const bucket = process.env.S3_UPLOAD_BUCKET
const publicBaseUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '')
if (process.env.NODE_ENV === 'production' && (!bucket || !publicBaseUrl)) {
  throw new Error('S3_UPLOAD_BUCKET and PUBLIC_BASE_URL are required in production')
}

// The instance profile supplies short lived credentials. No S3 keys are stored
// in the repository, user data, or the service environment file.
const s3 = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' })
const tempDir = path.join(os.tmpdir(), 'cloudchat-uploads')
fs.mkdirSync(tempDir, { recursive: true, mode: 0o700 })

const disallowedExtensions = new Set([
  '.html', '.htm', '.xhtml', '.svg', '.xml', '.js', '.mjs', '.cjs', '.ts',
  '.php', '.php3', '.php4', '.php5', '.phtml', '.exe', '.bat', '.cmd',
  '.sh', '.bash', '.bin', '.py', '.pl', '.cgi', '.jar', '.vbs', '.apk', '.msi',
])
const allowedMime = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'audio/', 'video/', 'application/pdf', 'application/zip',
  'application/x-zip-compressed', 'application/x-rar-compressed',
  'application/x-7z-compressed', 'application/msword',
  'application/vnd.openxmlformats-officedocument.', 'text/plain',
]

const upload = multer({
  storage: multer.diskStorage({
    destination: tempDir,
    filename: (req, file, cb) => cb(null, randomUUID()),
  }),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (disallowedExtensions.has(ext)) return cb(new Error('Lo?i t?p n�y kh�ng du?c ph�p'))
    if (ext && !/^\.[a-z0-9]{1,16}$/.test(ext)) return cb(new Error('Ph?n m? r?ng t?p kh�ng h?p l?'))
    if (!allowedMime.some((type) => file.mimetype.startsWith(type))) {
      return cb(new Error('D?nh d?ng t?p kh�ng du?c h? tr?'))
    }
    cb(null, true)
  },
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
})

router.post('/', authenticateToken, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      const message = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
        ? 'T?p vu?t qu� 25 MB' : err.message
      return res.status(400).json({ error: message })
    }
    if (!req.file) return res.status(400).json({ error: 'Chua ch?n t?p t?i l�n' })

    const key = `${randomUUID()}${path.extname(req.file.originalname).toLowerCase()}`
    try {
      await s3.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: fs.createReadStream(req.file.path),
        ContentLength: req.file.size,
        ContentType: req.file.mimetype,
      }))
      const safeOriginalName = path.basename(req.file.originalname).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      res.json({
        url: `${publicBaseUrl}/uploads/${key}`,
        fileName: safeOriginalName,
        fileSize: req.file.size,
        fileType: req.file.mimetype,
        message: 'T?i l�n th�nh c�ng',
      })
    } catch (error) {
      console.error('S3 upload failed:', error)
      res.status(502).json({ error: 'Kh�ng th? luu t?p' })
    } finally {
      await fs.promises.unlink(req.file.path).catch(() => {})
    }
  })
})

// Public chat attachment links use unguessable object names. S3 itself stays
// private; every node can serve a link, even if another node handled the upload.
downloadRoutes.get('/:key', async (req, res) => {
  const { key } = req.params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z0-9]{1,16})?$/i.test(key)) {
    return res.sendStatus(404)
  }
  const range = req.get('Range')
  if (range && !/^bytes=(\d+-\d*|-\d+)$/.test(range)) return res.sendStatus(416)

  try {
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key, ...(range ? { Range: range } : {}) }))
    const type = object.ContentType || 'application/octet-stream'
    res.status(object.ContentRange ? 206 : 200)
    res.set('Content-Type', type)
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Content-Security-Policy', "default-src 'none'; media-src 'self'; img-src 'self' data:")
    res.set('Accept-Ranges', 'bytes')
    res.set('Cache-Control', 'private, max-age=60')
    res.set('Content-Disposition', /^(image\/(jpeg|png|webp|gif)|audio\/|video\/|application\/pdf)/.test(type) ? 'inline' : 'attachment')
    if (object.ContentRange) res.set('Content-Range', object.ContentRange)
    if (object.ContentLength !== undefined) res.set('Content-Length', String(object.ContentLength))
    object.Body.on('error', (error) => {
      console.error('S3 download stream failed:', error)
      res.destroy(error)
    }).pipe(res)
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) return res.sendStatus(404)
    if (error.name === 'InvalidRange' || error.$metadata?.httpStatusCode === 416) return res.sendStatus(416)
    console.error('S3 download failed:', error)
    res.sendStatus(502)
  }
})

export default router
