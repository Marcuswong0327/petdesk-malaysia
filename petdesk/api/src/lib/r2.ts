import crypto from 'node:crypto'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { HttpError } from './errors.js'

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export type UploadScope =
  | 'posts'
  | 'logs'
  | 'gallery'
  | 'feedback'
  | 'vault'
  | 'messages'
  | 'avatars'
  | 'billing'

export interface PresignRequest {
  userId: string
  mimeType: string
  sizeBytes: number
  scope?: UploadScope
}

export interface PresignResult {
  provider: 'cloudflare-r2' | 'local-dev'
  uploadUrl: string
  publicUrl: string
  objectKey: string
  expiresInSeconds: number
}

export function validatePhotoUpload(mimeType: string, sizeBytes: number): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new HttpError(
      400,
      'Only JPEG, PNG, and WebP photos are supported.',
      'UNSUPPORTED_MEDIA_TYPE',
    )
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_IMAGE_SIZE_BYTES) {
    throw new HttpError(
      400,
      'Photo size must be between 1 byte and 10 MB.',
      'FILE_TOO_LARGE',
    )
  }
}

export function isR2Configured(source: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    source.R2_ACCOUNT_ID &&
      source.R2_ACCESS_KEY_ID &&
      source.R2_SECRET_ACCESS_KEY &&
      source.R2_BUCKET_NAME &&
      source.R2_PUBLIC_BASE_URL,
  )
}

export function buildPhotoObjectKey(
  userId: string,
  mimeType: string,
  scope: UploadScope = 'posts',
): string {
  const ext = MIME_TO_EXT[mimeType] ?? 'jpg'
  const datePrefix = new Date().toISOString().slice(0, 10)
  return `${scope}/${userId}/${datePrefix}/${crypto.randomUUID()}.${ext}`
}

let cachedS3Client: S3Client | null = null
let cachedS3ConfigKey: string | null = null

function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID!
  const accessKeyId = process.env.R2_ACCESS_KEY_ID!
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY!
  const configKey = `${accountId}:${accessKeyId}:${secretAccessKey}`

  if (!cachedS3Client || cachedS3ConfigKey !== configKey) {
    cachedS3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    })
    cachedS3ConfigKey = configKey
  }

  return cachedS3Client
}

export async function createPresignedPhotoUpload(
  req: PresignRequest,
  apiBaseUrl: string,
): Promise<PresignResult> {
  validatePhotoUpload(req.mimeType, req.sizeBytes)
  const objectKey = buildPhotoObjectKey(req.userId, req.mimeType, req.scope ?? 'posts')
  const expiresInSeconds = 300

  if (isR2Configured()) {
    const bucket = process.env.R2_BUCKET_NAME!
    const publicBase = process.env.R2_PUBLIC_BASE_URL!.replace(/\/+$/, '')
    const s3 = getR2Client()

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      ContentType: req.mimeType,
      ContentLength: req.sizeBytes,
      CacheControl: 'public, max-age=31536000, immutable',
    })

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
    return {
      provider: 'cloudflare-r2',
      uploadUrl,
      publicUrl: `${publicBase}/${objectKey}`,
      objectKey,
      expiresInSeconds,
    }
  }

  // Local dev fallback when Cloudflare R2 env vars are not yet provided
  const cleanApiBase = apiBaseUrl.replace(/\/+$/, '')
  return {
    provider: 'local-dev',
    uploadUrl: `${cleanApiBase}/api/uploads/local?key=${encodeURIComponent(objectKey)}`,
    publicUrl: `${cleanApiBase}/uploads/${objectKey}`,
    objectKey,
    expiresInSeconds,
  }
}

export async function createPresignedPhotoUploadBatch(
  reqs: PresignRequest[],
  apiBaseUrl: string,
): Promise<PresignResult[]> {
  for (const req of reqs) {
    validatePhotoUpload(req.mimeType, req.sizeBytes)
  }
  return Promise.all(reqs.map((req) => createPresignedPhotoUpload(req, apiBaseUrl)))
}
