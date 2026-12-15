import { describe, expect, it } from 'vitest'
import {
  buildCommentLikeNotification,
  buildCommentNotification,
  buildNewFollowerNotification,
  buildPostLikeNotification,
  buildReminderDueNotification,
  buildWelcomeNotification,
  chunkArray,
  getInactiveCutoffDate,
  isAdminEmail,
  isInvalidFcmErrorCode,
  isValidTargetUrl,
  MAX_BROADCAST_TEST_EMAILS,
  normalizeBroadcastLocale,
  normalizeEmailList,
  parseAdminEmails,
  parseBroadcastTestEmails,
  resolveBroadcastCopyForLocale,
  resolveCommentNotificationTargets,
  resolveWebpushLink,
  sanitizeTargetUrl,
  truncateSnippet,
} from './notificationRules.js'

describe('notificationRules', () => {
  it('parses and checks admin emails case-insensitively', () => {
    const set = parseAdminEmails(' Founder@PetDesk.my , ops@petdesk.my , ')
    expect(set.size).toBe(2)
    expect(isAdminEmail('founder@petdesk.my', 'Founder@PetDesk.my,ops@petdesk.my')).toBe(true)
    expect(isAdminEmail('user@example.com', 'Founder@PetDesk.my')).toBe(false)
    expect(isAdminEmail(null, 'Founder@PetDesk.my')).toBe(false)
  })

  it('sanitizes and validates target URLs safely', () => {
    expect(sanitizeTargetUrl('/posts/abc123')).toBe('/posts/abc123')
    expect(sanitizeTargetUrl('https://petdesk.my/deals/free-treats')).toBe(
      'https://petdesk.my/deals/free-treats',
    )
    expect(sanitizeTargetUrl('javascript:alert(1)')).toBe('/feed')
    expect(sanitizeTargetUrl('//evil.example/phish')).toBe('/feed')
    expect(sanitizeTargetUrl('http://insecure.example')).toBe('/feed')
    expect(sanitizeTargetUrl('')).toBe('/feed')

    expect(isValidTargetUrl('/calendar')).toBe(true)
    expect(isValidTargetUrl('/calendar?action=quick-log')).toBe(true)
    expect(isValidTargetUrl('/calendar?action=reminder')).toBe(true)
    expect(isValidTargetUrl('https://petdesk.my/promo')).toBe(true)
    expect(isValidTargetUrl('javascript:alert(1)')).toBe(false)
    expect(isValidTargetUrl('//evil.com')).toBe(false)
  })

  it('deduplicates comment and reply recipients and never notifies self', () => {
    // Top-level comment by another user on post author's post
    expect(
      resolveCommentNotificationTargets({
        actorId: 'u2',
        postAuthorId: 'u1',
        replyToUserId: null,
      }),
    ).toEqual([{ userId: 'u1', type: 'POST_COMMENT' }])

    // Self-comment on own post -> no notification
    expect(
      resolveCommentNotificationTargets({
        actorId: 'u1',
        postAuthorId: 'u1',
        replyToUserId: null,
      }),
    ).toEqual([])

    // Reply to a third user on post author's post -> notifies both distinctly
    expect(
      resolveCommentNotificationTargets({
        actorId: 'u3',
        postAuthorId: 'u1',
        replyToUserId: 'u2',
      }),
    ).toEqual([
      { userId: 'u2', type: 'COMMENT_REPLY' },
      { userId: 'u1', type: 'POST_COMMENT' },
    ])

    // Reply directly to post author -> single COMMENT_REPLY notification (deduped)
    expect(
      resolveCommentNotificationTargets({
        actorId: 'u2',
        postAuthorId: 'u1',
        replyToUserId: 'u1',
      }),
    ).toEqual([{ userId: 'u1', type: 'COMMENT_REPLY' }])
  })

  it('formats actor-named notifications clearly for likes, comments, follows, welcome, and reminders', () => {
    expect(buildWelcomeNotification('Marcus Wong').title).toBe('Welcome to PetDesk, Marcus!')

    const postLike = buildPostLikeNotification('Sarah', 'My golden retriever loves swimming!', 'p1')
    expect(postLike.title).toBe('Sarah liked your post')
    expect(postLike.body).toContain('My golden retriever')
    expect(postLike.targetUrl).toBe('/posts/p1')

    const commentLike = buildCommentLikeNotification('Daniel', 'Great tip about heartworm chews', 'p2')
    expect(commentLike.title).toBe('Daniel liked your comment')
    expect(commentLike.targetUrl).toBe('/posts/p2')

    const reply = buildCommentNotification({
      type: 'COMMENT_REPLY',
      actorName: 'Aina',
      commentContent: 'Try salmon oil, it helped Milo too!',
      postId: 'p3',
    })
    expect(reply.title).toBe('Aina replied to your comment')
    expect(reply.body).toContain('salmon oil')

    const follower = buildNewFollowerNotification('Maya', 'u9')
    expect(follower.title).toBe('Maya started following you')
    expect(follower.targetUrl).toBe('/users/u9')

    const reminder = buildReminderDueNotification({
      reminderTitle: 'Heartworm Chew',
      petName: 'Milo',
      note: 'Give after dinner',
    })
    expect(reminder.title).toBe('Heartworm Chew - Milo')
    expect(reminder.body).toBe('Give after dinner - Milo')
    expect(reminder.targetUrl).toBe('/calendar')

    const reminderNoNote = buildReminderDueNotification({
      reminderTitle: 'Vet Appointment',
      petName: 'Teddy',
      note: '   ',
    })
    expect(reminderNoNote.title).toBe('Vet Appointment - Teddy')
    expect(reminderNoNote.body).toBe('Vet Appointment - Teddy')

    const reminderNoPet = buildReminderDueNotification({
      reminderTitle: 'Weigh-in',
      petName: null,
      note: 'Before breakfast',
    })
    expect(reminderNoPet.title).toBe('Weigh-in')
    expect(reminderNoPet.body).toBe('Before breakfast')
  })

  it('truncates long snippets, chunks arrays cleanly, and recognizes invalid FCM error codes', () => {
    const long = 'a'.repeat(120)
    expect(truncateSnippet(long, 20).length).toBeLessThanOrEqual(20)
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])

    expect(isInvalidFcmErrorCode('messaging/registration-token-not-registered')).toBe(true)
    expect(isInvalidFcmErrorCode('messaging/invalid-registration-token')).toBe(true)
    expect(isInvalidFcmErrorCode('messaging/invalid-argument')).toBe(false)
    expect(isInvalidFcmErrorCode('messaging/internal-error')).toBe(false)
    expect(isInvalidFcmErrorCode(undefined)).toBe(false)
  })

  it('resolves webpush fcmOptions.link to a valid HTTPS URL or omits it when non-HTTPS', () => {
    expect(resolveWebpushLink('/calendar', 'https://petdesk.my')).toBe('https://petdesk.my/calendar')
    expect(resolveWebpushLink('/calendar?action=quick-log', 'https://petdesk.my')).toBe(
      'https://petdesk.my/calendar?action=quick-log',
    )
    expect(resolveWebpushLink('/posts/p1?ref=push', 'http://localhost:5173, https://petdesk.my/')).toBe(
      'https://petdesk.my/posts/p1?ref=push',
    )
    expect(resolveWebpushLink('/calendar', 'http://localhost:5173')).toBeUndefined()
    expect(resolveWebpushLink('/calendar', undefined)).toBeUndefined()
    expect(resolveWebpushLink('https://partner.example/deal', 'http://localhost:5173')).toBe(
      'https://partner.example/deal',
    )
  })

  it('computes inactive audience cutoffs accurately', () => {
    const now = new Date('2026-12-10T12:00:00.000Z')
    expect(getInactiveCutoffDate('ALL_OPTED_IN', now)).toBeNull()
    expect(getInactiveCutoffDate('TEST_SELF', now)).toBeNull()
    expect(getInactiveCutoffDate('INACTIVE_3D', now)?.toISOString()).toBe(
      '2026-12-07T12:00:00.000Z',
    )
    expect(getInactiveCutoffDate('INACTIVE_7D', now)?.toISOString()).toBe(
      '2026-12-03T12:00:00.000Z',
    )
  })

  it('normalizes broadcast locales and resolves localized copy with English fallback', () => {
    expect(normalizeBroadcastLocale('zh')).toBe('zh')
    expect(normalizeBroadcastLocale('MS')).toBe('ms')
    expect(normalizeBroadcastLocale('en')).toBe('en')
    expect(normalizeBroadcastLocale('ja')).toBe('en')
    expect(normalizeBroadcastLocale(null)).toBe('en')

    const fallback = { title: 'Log today for +5 pts', body: 'Keep your furbaby streak alive!' }
    const translations = {
      zh: { title: ' 今天打卡赚 +5 积分 ', body: ' 保持毛孩的连续记录！ ' },
      ms: { title: 'Log hari ini untuk +5 mata', body: 'Kekalkan streak si bulus anda!' },
    }

    expect(resolveBroadcastCopyForLocale(fallback, translations, 'zh')).toEqual({
      locale: 'zh',
      title: '今天打卡赚 +5 积分',
      body: '保持毛孩的连续记录！',
    })
    expect(resolveBroadcastCopyForLocale(fallback, translations, 'ms')).toEqual({
      locale: 'ms',
      title: 'Log hari ini untuk +5 mata',
      body: 'Kekalkan streak si bulus anda!',
    })
    expect(resolveBroadcastCopyForLocale(fallback, translations, 'en')).toEqual({
      locale: 'en',
      title: 'Log today for +5 pts',
      body: 'Keep your furbaby streak alive!',
    })

    // Partial or blank translation falls back to English
    expect(
      resolveBroadcastCopyForLocale(fallback, { zh: { title: '   ', body: '只有正文' } }, 'zh'),
    ).toEqual({
      locale: 'en',
      title: 'Log today for +5 pts',
      body: 'Keep your furbaby streak alive!',
    })
    expect(resolveBroadcastCopyForLocale(fallback, undefined, 'ms')).toEqual({
      locale: 'en',
      title: 'Log today for +5 pts',
      body: 'Keep your furbaby streak alive!',
    })
  })

  it('normalizes and caps beta/test broadcast email lists without granting admin access', () => {
    expect(
      normalizeEmailList(' Alice@Gmail.com, bob@gmail.com \n ALICE@gmail.com ; charlie@petdesk.my '),
    ).toEqual(['alice@gmail.com', 'bob@gmail.com', 'charlie@petdesk.my'])

    expect(
      normalizeEmailList([' First@Example.com ', 'first@example.com', 'second@example.com']),
    ).toEqual(['first@example.com', 'second@example.com'])

    expect(parseBroadcastTestEmails(undefined)).toEqual([])
    expect(parseBroadcastTestEmails(' , \n ')).toEqual([])

    const many = Array.from({ length: 65 }, (_, i) => `user${i}@example.com`)
    expect(normalizeEmailList(many)).toHaveLength(MAX_BROADCAST_TEST_EMAILS)

    // Test emails never grant admin access
    expect(isAdminEmail('alice@gmail.com', 'founder@petdesk.my')).toBe(false)
  })
})
