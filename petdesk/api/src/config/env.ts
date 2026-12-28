import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  DEV_AUTH_BYPASS: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_BASE_URL: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  BROADCAST_TEST_EMAILS: z.string().optional(),
  ADMIN_API_KEY: z.string().optional(),
  ENABLE_REMINDER_SCHEDULER: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  REMINDER_POLL_INTERVAL_MS: z.coerce.number().int().min(10_000).default(15_000),
  API_PUBLIC_BASE_URL: z.string().optional(),
  HITPAY_API_KEY: z.string().optional(),
  HITPAY_WEBHOOK_SALT: z.string().optional(),
  HITPAY_SALT: z.string().optional(),
  HITPAY_SANDBOX: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  HITPAY_MONTHLY_METHODS: z.string().optional(),
  HITPAY_YEARLY_METHODS: z.string().optional(),
})

export type AppEnv = z.infer<typeof envSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source)
}

export const env = loadEnv()
