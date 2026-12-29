import fs from 'node:fs/promises'
import path from 'node:path'
import express, { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import {
  createPresignedPhotoUpload,
  createPresignedPhotoUploadBatch,
  MAX_IMAGE_SIZE_BYTES,
} from '../lib/r2.js'
import { HttpError } from '../lib/errors.js'

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads')

const presignFileSchema = z.object({
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_SIZE_BYTES),
})

const presignSchema = presignFileSchema.extend({
  scope: z
    .enum(['posts', 'logs', 'gallery', 'feedback', 'vault', 'messages', 'avatars', 'billing'])
    .default('posts'),
})

const presignBatchSchema = z.object({
  scope: z
    .enum(['posts', 'logs', 'gallery', 'feedback', 'vault', 'messages', 'avatars', 'billing'])
    .default('posts'),
  files: z.array(presignFileSchema).min(1).max(20),
})

function resolveApiBaseUrl(req: AuthedRequest): string {
  const protocol = req.header('x-forwarded-proto') || req.protocol
  const host = req.header('x-forwarded-host') || req.get('host') || 'localhost:3001'
  return `${protocol}://${host}`
}

export const uploadsRouter = Router()

uploadsRouter.post('/presign', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = presignSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid upload request', 'VALIDATION_ERROR')
    }

    const result = await createPresignedPhotoUpload(
      {
        userId: req.user!.id,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        scope: parsed.data.scope,
      },
      resolveApiBaseUrl(req),
    )

    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})

uploadsRouter.post('/presign-batch', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = presignBatchSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid batch upload request',
        'VALIDATION_ERROR',
      )
    }

    const items = await createPresignedPhotoUploadBatch(
      parsed.data.files.map((file) => ({
        userId: req.user!.id,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        scope: parsed.data.scope,
      })),
      resolveApiBaseUrl(req),
    )

    res.status(201).json({ items })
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
        (!key.startsWith('posts/') &&
          !key.startsWith('logs/') &&
          !key.startsWith('gallery/') &&
          !key.startsWith('feedback/') &&
          !key.startsWith('vault/') &&
          !key.startsWith('messages/') &&
          !key.startsWith('avatars/') &&
          !key.startsWith('billing/'))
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
