import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/errors.js'
import {
  FEEDBACK_CATEGORIES,
  MAX_FEEDBACK_MESSAGE_LENGTH,
} from '../lib/feedbackRules.js'
import { createUserFeedback } from '../services/feedbackService.js'

const screenshotSchema = z.object({
  objectKey: z.string().trim().min(1).max(300),
  url: z
    .string()
    .trim()
    .url()
    .max(1000)
    .refine((val) => /^https?:\/\//i.test(val), 'Screenshot URL must use http or https'),
})

const createFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES).default('IDEA'),
  message: z
    .string()
    .trim()
    .min(1, 'Please write a short message.')
    .max(
      MAX_FEEDBACK_MESSAGE_LENGTH,
      `Message must be ${MAX_FEEDBACK_MESSAGE_LENGTH} characters or less.`,
    ),
  screenshot: screenshotSchema.nullable().optional(),
  pagePath: z.string().trim().max(200).nullable().optional(),
  locale: z.string().trim().max(10).nullable().optional(),
  clientEnv: z.string().trim().max(80).nullable().optional(),
})

export const feedbackRouter = Router()

feedbackRouter.post('/', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createFeedbackSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid feedback payload',
        'VALIDATION_ERROR',
      )
    }

    const feedback = await createUserFeedback({
      userId: req.user!.id,
      category: parsed.data.category,
      message: parsed.data.message,
      screenshot: parsed.data.screenshot ?? null,
      pagePath: parsed.data.pagePath ?? null,
      locale: parsed.data.locale ?? req.user!.locale ?? null,
      clientEnv: parsed.data.clientEnv ?? null,
    })

    res.status(201).json({ feedback })
  } catch (err) {
    next(err)
  }
})
