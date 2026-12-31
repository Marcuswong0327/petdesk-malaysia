import type { BroadcastCategory, BroadcastLocale } from './api'

export type BroadcastTemplatePhase = 'habit' | 'community'

export interface BroadcastDestinationPreset {
  id: string
  label: string
  shortBadge: string
  url: string
  hint: string
}

export interface BroadcastTemplate {
  id: string
  phase: BroadcastTemplatePhase
  name: string
  recommendedTimeMyt: string
  category: BroadcastCategory
  targetUrl: string
  copy: Record<BroadcastLocale, { title: string; body: string }>
}

export const BROADCAST_DESTINATIONS: readonly BroadcastDestinationPreset[] = [
  {
    id: 'quick-log',
    label: '+ Quick Log Sheet (88%)',
    shortBadge: '88% Quick Log',
    url: '/calendar?action=quick-log',
    hint: 'Opens Calendar & pulls up the 88% Quick Logs drawer',
  },
  {
    id: 'reminder',
    label: '+ Reminder Sheet (88%)',
    shortBadge: '88% Reminder',
    url: '/calendar?action=reminder',
    hint: 'Opens Calendar & pulls up the 88% Reminder Categories drawer',
  },
  {
    id: 'rewards',
    label: 'Rewards & Missions',
    shortBadge: 'Rewards Page',
    url: '/rewards',
    hint: 'Opens points balance, 7-day streak & gift catalogue',
  },
  {
    id: 'calendar',
    label: 'Care Calendar',
    shortBadge: 'Calendar',
    url: '/calendar',
    hint: 'Opens daily timeline & upcoming care reminders',
  },
  {
    id: 'feed',
    label: 'Community Feed',
    shortBadge: 'Community',
    url: '/feed',
    hint: 'Opens Malaysia pet parents feed for photos & Q&A',
  },
  {
    id: 'compose',
    label: 'New Community Post',
    shortBadge: 'New Post',
    url: '/feed?compose=1',
    hint: 'Opens Community & pulls up the Write freely post composer',
  },
  {
    id: 'gallery',
    label: 'Growth Gallery',
    shortBadge: 'Gallery',
    url: '/gallery',
    hint: 'Opens monthly pet growth photo gallery',
  },
] as const

export const BROADCAST_TEMPLATES: readonly BroadcastTemplate[] = [
  // Phase 1: Cultivate daily Care Log & Reminder habit + Rewards motivation
  {
    id: 'phase1-morning-log',
    phase: 'habit',
    name: 'Morning Quick Care Log',
    recommendedTimeMyt: 'Best: 8:30–9:30 AM MYT',
    category: 'NEWS',
    targetUrl: '/calendar?action=quick-log',
    copy: {
      en: {
        title: 'Did your furbaby eat yet? 🐾',
        body: 'Tap to log today’s meal or walk in 5 seconds and earn +5 pts toward free pet treats!',
      },
      zh: {
        title: '今天给毛孩打卡了吗？🐾',
        body: '点开 5 秒记录今天的一餐或散步，马上赚 +5 积分换免费宠物零食！',
      },
      ms: {
        title: 'Dah beri si bulus makan? 🐾',
        body: 'Ketik untuk catat makanan atau jalan pagi dalam 5 saat dan dapat +5 mata ganjaran!',
      },
    },
  },
  {
    id: 'phase1-set-reminder',
    phase: 'habit',
    name: 'Set a Care Reminder',
    recommendedTimeMyt: 'Best: 12:30 PM or 8:00 PM MYT',
    category: 'NEWS',
    targetUrl: '/calendar?action=reminder',
    copy: {
      en: {
        title: 'Never forget meds or grooming ⏰',
        body: 'Set 1 quick care reminder for your furbaby today and collect +5 pts right away.',
      },
      zh: {
        title: '别忘了毛孩的驱虫和美容 ⏰',
        body: '花 10 秒设一个日常提醒，马上领取 +5 积分，再也不会错过重要护理！',
      },
      ms: {
        title: 'Jangan lupa ubat atau grooming ⏰',
        body: 'Tetapkan 1 peringatan penjagaan untuk si bulus hari ini dan kumpul +5 mata terus!',
      },
    },
  },
  {
    id: 'phase1-evening-streak',
    phase: 'habit',
    name: 'Evening Streak Rescue',
    recommendedTimeMyt: 'Best: 8:30 PM MYT (Before Midnight)',
    category: 'NEWS',
    targetUrl: '/calendar?action=quick-log',
    copy: {
      en: {
        title: 'Keep your streak alive tonight! 🔥',
        body: '1 quick log or reminder before midnight earns up to +10 pts today plus a +2 pt daily streak bonus!',
      },
      zh: {
        title: '今晚别让连续打卡断掉！🔥',
        body: '午夜前完成 1 次记录或提醒即可赚高达 +10 积分，还能领取每日 +2 积分连续打卡奖励！',
      },
      ms: {
        title: 'Jangan biar streak putus malam ini! 🔥',
        body: '1 catatan atau peringatan sebelum tengah malam beri hingga +10 mata dan bonus streak harian +2 mata!',
      },
    },
  },
  {
    id: 'phase1-rewards-push',
    phase: 'habit',
    name: 'Turn Care Into Free Rewards',
    recommendedTimeMyt: 'Best: 8:00 PM MYT',
    category: 'GIFT',
    targetUrl: '/rewards',
    copy: {
      en: {
        title: 'Stack points for free pet treats 🎁',
        body: 'Log daily care & set reminders to earn +10 pts/day plus weekly streak bonuses. See what you can redeem!',
      },
      zh: {
        title: '日常照顾毛孩也能换免费好礼 🎁',
        body: '每天记录和设提醒可赚 +10 积分加每周连续奖励，点开看看可兑换的零食和玩具！',
      },
      ms: {
        title: 'Kumpul mata untuk hadiah si bulus 🎁',
        body: 'Catat rutin & peringatan harian untuk +10 mata/hari dan bonus streak mingguan. Lihat hadiah menarik!',
      },
    },
  },

  // Phase 2: Graduate habitual users into Community photos & Q&A
  {
    id: 'nye-2026-fireworks-celebrate',
    phase: 'community',
    name: 'NYE 2026 Fireworks Safety & Countdown Share',
    recommendedTimeMyt: 'Best: 31 Dec 6:00–9:00 PM MYT',
    category: 'NEWS',
    targetUrl: '/feed?compose=1',
    copy: {
      en: {
        title: 'Last day of 2026! Keep pets safe tonight 🎆',
        body: "Lots of fireworks tonight, so keep your pets cosy indoors. Share how you're celebrating into 2027 in Community!",
      },
      zh: {
        title: '2026 最后一天！今晚记得安抚毛孩 🎆',
        body: '今晚烟花很多，记得关好门窗陪伴毛孩。也欢迎到社区发帖分享你们怎么一起跨年迎 2027！',
      },
      ms: {
        title: 'Hari terakhir 2026! Jaga haiwan malam ini 🎆',
        body: 'Banyak bunga api malam ini, pastikan haiwan anda selesa di dalam rumah. Kongsi sambutan 2027 anda di Komuniti!',
      },
    },
  },
  {
    id: 'phase2-weekend-photo',
    phase: 'community',
    name: 'Weekend Furbaby Photo Share',
    recommendedTimeMyt: 'Best: Sat / Sun 10:30 AM MYT',
    category: 'NEWS',
    targetUrl: '/feed',
    copy: {
      en: {
        title: 'Show off your furbaby today 📸',
        body: 'Pet parents in Malaysia are sharing weekend moments in Community. Post a photo and say hi.',
      },
      zh: {
        title: '周末来晒晒你的毛孩吧 📸',
        body: '马来西亚的毛孩爸妈们正在社区分享可爱瞬间，快来发张照片打个招呼！',
      },
      ms: {
        title: 'Jom kongsi gambar comel si bulus 📸',
        body: 'Ramai pemilik haiwan di Malaysia berkongsi momen hujung minggu. Muat naik foto anda hari ini.',
      },
    },
  },
  {
    id: 'phase2-ask-community',
    phase: 'community',
    name: 'Ask Malaysia Pet Parents (Q&A)',
    recommendedTimeMyt: 'Best: 8:30 PM MYT',
    category: 'NEWS',
    targetUrl: '/feed',
    copy: {
      en: {
        title: 'Got a pet care question? 💬',
        body: 'Ask dog and cat owners in Malaysia about food, grooming, or vet tips.',
      },
      zh: {
        title: '养宠遇到小难题了吗？💬',
        body: '无论是粮油、美容还是看兽医经验，来 PetDesk 社区问问马来西亚毛孩爸妈们吧！',
      },
      ms: {
        title: 'Ada soalan tentang penjagaan haiwan? 💬',
        body: 'Tanya komuniti ibu bapa kucing & anjing Malaysia tentang makanan, grooming atau tip vet hari ini!',
      },
    },
  },
] as const

export const MAX_BROADCAST_TEST_EMAILS = 50

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parseBroadcastEmailInput(
  rawInput: string,
  existingEmails: readonly string[] = [],
  maxCount = MAX_BROADCAST_TEST_EMAILS,
): {
  validEmails: string[]
  invalidTokens: string[]
  truncatedCount: number
} {
  const seen = new Set<string>()
  const validEmails: string[] = []
  const invalidTokens: string[] = []
  let truncatedCount = 0

  for (const existing of existingEmails) {
    const clean = existing.trim().toLowerCase()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    if (validEmails.length < maxCount) {
      validEmails.push(clean)
    }
  }

  const tokens = rawInput
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)

  for (const token of tokens) {
    const clean = token.toLowerCase()
    if (!SIMPLE_EMAIL_REGEX.test(clean)) {
      invalidTokens.push(token)
      continue
    }
    if (seen.has(clean)) continue
    seen.add(clean)
    if (validEmails.length >= maxCount) {
      truncatedCount += 1
      continue
    }
    validEmails.push(clean)
  }

  return { validEmails, invalidTokens, truncatedCount }
}

export function getDestinationBadgeForUrl(url: string): string | null {
  const trimmed = url.trim()
  const preset = BROADCAST_DESTINATIONS.find((item) => item.url === trimmed)
  return preset?.shortBadge ?? null
}
