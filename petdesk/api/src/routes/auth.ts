import { Router } from 'express'
import { extractVerifiedIdentity, upsertUserFromIdentity } from '../middleware/auth.js'
import { prisma } from '../lib/prisma.js'

export const authRouter = Router()

authRouter.post('/sync', async (req, res, next) => {
  try {
    const identity = await extractVerifiedIdentity(req)
    const user = await upsertUserFromIdentity(identity)
    const savedCount = await prisma.postStar.count({
      where: { userId: user.id, post: { deletedAt: null } },
    })
    res.json({ user: { ...user, savedCount } })
  } catch (err) {
    next(err)
  }
})
