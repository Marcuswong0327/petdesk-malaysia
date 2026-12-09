import fs from 'node:fs/promises'
import path from 'node:path'
import express, { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { createPresignedPhotoUpload, MAX_IMAGE_SIZE_BYTES } from '../lib/r2.js'
import { HttpError } from '../lib/errors.js'

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads')

const presignSchema = z.object({
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_SIZE_BYTES),
  scope: z.enum(['posts', 'logs', 'gallery']).default('posts'),
})

export const uploadsRouter = Router()

uploadsRouter.post('/presign', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = presignSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid upload request', 'VALIDATION_ERROR')
    }

    const protocol = req.header('x-forwarded-proto') || req.protocol
    const host = req.header('x-forwarded-host') || req.get('host') || 'localhost:3001'
    const apiBaseUrl = `${protocol}://${host}`

    const result = await createPresignedPhotoUpload(
      {
        userId: req.user!.id,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        scope: parsed.data.scope,
      },
      apiBaseUrl,
    )

    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})

// Local dev fallback upload receiver (only active when R2 is not configured)
uploadsRouter.put(
  '/local',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '10mb' }),
  async (req, res, next) => {
    try {
      const key = typeof req.query.key === 'string' ? req.query.key : ''
      if (
        !key ||
        key.includes('..') ||
        (!key.startsWith('posts/') && !key.startsWith('logs/') && !key.startsWith('gallery/'))
      ) {
        throw new HttpError(400, 'Invalid upload object key', 'INVALID_KEY')
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new HttpError(400, 'Empty image payload', 'EMPTY_BODY')
      }

      const targetPath = path.resolve(LOCAL_UPLOADS_DIR, key)
      if (!targetPath.startsWith(LOCAL_UPLOADS_DIR)) {
        throw new HttpError(400, 'Invalid upload path', 'INVALID_KEY')
      }

      await fs.mkdir(path.dirname(targetPath), { recursive: true })
      await fs.writeFile(targetPath, req.body)
      res.status(200).json({ ok: true, objectKey: key })
    } catch (err) {
      next(err)
    }
  },
)
