import {
  interpolate,
  type LanguageCode,
  type TranslationParams,
} from '../lib/i18n'
import { en, type TranslationKey } from './en'
import { zh } from './zh'
import { ms } from './ms'
import type {
  DailyHabitItem,
  RedemptionStatus,
  ReminderCategory,
  RepeatInterval,
  RewardCategory,
  StarterTaskItem,
} from '../lib/api'

export type { TranslationKey }

export const DICTIONARIES: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  zh,
  ms,
}

export function translate(
  language: LanguageCode,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const dict = DICTIONARIES[language] ?? DICTIONARIES.en
  const template = dict[key] ?? DICTIONARIES.en[key]
  return interpolate(template, params)
}

/* ==========================================================================
   Domain Label Mappers (Built-in system keys -> localized display text)
   ========================================================================== */

const BUILT_IN_CARE_CATEGORY_LABELS: Record<string, Record<LanguageCode, string>> = {
  deworming: { en: 'Deworming', zh: '驱虫', ms: 'Ubat Cacing' },
  flea: { en: 'Flea', zh: '除跳蚤', ms: 'Kutu' },
  food: { en: 'Food', zh: '喂食', ms: 'Makanan' },
  feces: { en: 'Feces', zh: '排便', ms: 'Najis' },
  tick: { en: 'Tick', zh: '除蜱虫', ms: 'Sengkenit' },
  vomit: { en: 'Vomit', zh: '呕吐', ms: 'Muntah' },
  urine: { en: 'Urine', zh: '排尿', ms: 'Air Kencing' },
  grooming: { en: 'Grooming', zh: '美容护理', ms: 'Dandanan' },
  walk: { en: 'Walk', zh: '遛弯', ms: 'Bersiar' },
  nails: { en: 'Nails', zh: '剪指甲', ms: 'Potong Kuku' },
}

export function getLocalizedCareCategoryLabel(
  language: LanguageCode,
  categoryKey: string,
  fallbackLabel: string,
): string {
  const mapped = BUILT_IN_CARE_CATEGORY_LABELS[categoryKey]
  return mapped ? mapped[language] : fallbackLabel
}

const CUSTOM_ICON_LABELS: Record<string, Record<LanguageCode, string>> = {
  sparkles: { en: 'General', zh: '常规', ms: 'Umum' },
  bath: { en: 'Bath', zh: '洗澡', ms: 'Mandi' },
  pill: { en: 'Supplement', zh: '保健品', ms: 'Suplemen' },
  droplet: { en: 'Drops', zh: '滴剂', ms: 'Titisan' },
  activity: { en: 'Activity', zh: '运动', ms: 'Aktiviti' },
  bandage: { en: 'Care', zh: '护理', ms: 'Penjagaan' },
  heart: { en: 'Health', zh: '健康', ms: 'Kesihatan' },
  stethoscope: { en: 'Checkup', zh: '体检', ms: 'Pemeriksaan' },
}

export function getLocalizedCustomIconLabel(
  language: LanguageCode,
  iconKey: string,
  fallbackLabel: string,
): string {
  const mapped = CUSTOM_ICON_LABELS[iconKey]
  return mapped ? mapped[language] : fallbackLabel
}

const REMINDER_CATEGORY_LABELS: Record<
  ReminderCategory,
  Record<LanguageCode, { label: string; defaultTitle: string }>
> = {
  weight: {
    en: { label: 'Weight', defaultTitle: 'Weight Check' },
    zh: { label: '体重', defaultTitle: '体重记录' },
    ms: { label: 'Berat', defaultTitle: 'Semakan Berat' },
  },
  vaccine: {
    en: { label: 'Vaccine', defaultTitle: 'Vaccination' },
    zh: { label: '疫苗', defaultTitle: '接种疫苗' },
    ms: { label: 'Vaksin', defaultTitle: 'Vaksinasi' },
  },
  appointment: {
    en: { label: 'Appointment', defaultTitle: 'Vet Appointment' },
    zh: { label: '预约', defaultTitle: '兽医预约' },
    ms: { label: 'Temujanji', defaultTitle: 'Temujanji Vet' },
  },
  medication: {
    en: { label: 'Medication', defaultTitle: 'Give Medication' },
    zh: { label: '喂药', defaultTitle: '按时喂药' },
    ms: { label: 'Ubat', defaultTitle: 'Beri Ubat' },
  },
}

export function getLocalizedReminderCategoryLabel(
  language: LanguageCode,
  category: ReminderCategory,
): string {
  return REMINDER_CATEGORY_LABELS[category]?.[language]?.label ?? category
}

export function getLocalizedReminderDefaultTitle(
  language: LanguageCode,
  category: ReminderCategory,
): string {
  return REMINDER_CATEGORY_LABELS[category]?.[language]?.defaultTitle ?? category
}

const REPEAT_INTERVAL_LABELS: Record<RepeatInterval, Record<LanguageCode, string>> = {
  DAILY: { en: 'Daily', zh: '每天', ms: 'Setiap hari' },
  WEEKLY: { en: 'Weekly', zh: '每周', ms: 'Setiap minggu' },
  BIWEEKLY: { en: 'Every 2 Weeks', zh: '每两周', ms: 'Setiap 2 minggu' },
  MONTHLY: { en: 'Monthly', zh: '每月', ms: 'Setiap bulan' },
  QUARTERLY: { en: 'Every 3 Months', zh: '每3个月', ms: 'Setiap 3 bulan' },
  YEARLY: { en: 'Yearly', zh: '每年', ms: 'Setiap tahun' },
}

export function getLocalizedRepeatIntervalLabel(
  language: LanguageCode,
  interval: RepeatInterval,
): string {
  return REPEAT_INTERVAL_LABELS[interval]?.[language] ?? interval
}

const STARTER_TASK_TEXT: Record<
  StarterTaskItem['key'],
  Record<LanguageCode, { title: string; description: string }>
> = {
  ADD_HOMESCREEN: {
    en: {
      title: 'Add PetDesk to Home Screen',
      description: 'Install PetDesk as an app on your phone for instant one-tap access.',
    },
    zh: {
      title: '将 PetDesk 添加到主屏幕',
      description: '将 PetDesk 安装到手机主屏幕，一键快速打开使用。',
    },
    ms: {
      title: 'Tambah PetDesk ke Skrin Utama',
      description: 'Pasang PetDesk sebagai aplikasi di telefon untuk akses pantas satu ketikan.',
    },
  },
  ENABLE_NOTIFICATIONS: {
    en: {
      title: 'Enable Push Notifications',
      description: 'Turn on care reminder and community alerts on your device.',
    },
    zh: {
      title: '开启推送通知',
      description: '在设备上开启护理提醒和社区互动通知。',
    },
    ms: {
      title: 'Aktifkan Notifikasi Tolak',
      description: 'Hidupkan peringatan penjagaan dan makluman komuniti pada peranti anda.',
    },
  },
  CREATE_PET: {
    en: {
      title: 'Create Your First Pet Profile',
      description: 'Add your dog, cat, or furry buddy under Calendar or Gallery.',
    },
    zh: {
      title: '创建第一只宠物档案',
      description: '在日历、相册或个人主页添加你的狗狗、猫咪或小宠伙伴。',
    },
    ms: {
      title: 'Cipta Profil Haiwan Pertama Anda',
      description: 'Tambah anjing, kucing, atau rakan berbulu anda di Kalendar atau Galeri.',
    },
  },
  FIRST_PHOTO_POST: {
    en: {
      title: 'Share Your First Post',
      description: 'Publish your first post to the PetDesk Community feed.',
    },
    zh: {
      title: '发布第一条动态',
      description: '在 PetDesk 社区发布你的第一条动态。',
    },
    ms: {
      title: 'Kongsi Kiriman Pertama Anda',
      description: 'Terbitkan kiriman pertama anda ke suapan Komuniti PetDesk.',
    },
  },
  FIRST_LIKE: {
    en: {
      title: 'Comment & Like a Community Post',
      description: 'Leave a comment and tap the heart on a community post to connect with fellow pet parents.',
    },
    zh: {
      title: '评论并点赞一条社区动态',
      description: '在社区动态下留言并点赞，与其他宠友互动交流。',
    },
    ms: {
      title: 'Komen & Sukai Kiriman Komuniti',
      description: 'Tinggalkan komen dan ketik butang hati pada kiriman komuniti untuk berinteraksi dengan pemilik haiwan lain.',
    },
  },
}

export function getLocalizedStarterTask(
  language: LanguageCode,
  key: StarterTaskItem['key'],
  fallbackTitle: string,
  fallbackDescription: string,
): { title: string; description: string } {
  return STARTER_TASK_TEXT[key]?.[language] ?? { title: fallbackTitle, description: fallbackDescription }
}

const DAILY_HABIT_TEXT: Record<
  DailyHabitItem['key'],
  Record<LanguageCode, { title: string; description: string }>
> = {
  CARE_LOG: {
    en: {
      title: 'Log a Pet Care Entry',
      description: 'Record a meal, walk, medicine, or care moment in Calendar.',
    },
    zh: {
      title: '记录一次宠物护理',
      description: '在日历中记录喂食、遛弯、喂药或日常护理时刻。',
    },
    ms: {
      title: 'Rekod Log Penjagaan Haiwan',
      description: 'Catat makanan, bersiar, ubat, atau detik penjagaan di Kalendar.',
    },
  },
  REMINDER: {
    en: {
      title: 'Add or Complete a Reminder',
      description: 'Schedule a new care reminder or check off a due one.',
    },
    zh: {
      title: '添加或完成一条提醒',
      description: '创建新的护理提醒，或勾选完成已到期的提醒。',
    },
    ms: {
      title: 'Tambah atau Selesaikan Peringatan',
      description: 'Jadualkan peringatan penjagaan baharu atau tandakan yang telah selesai.',
    },
  },
}

export function getLocalizedDailyHabit(
  language: LanguageCode,
  key: DailyHabitItem['key'],
  fallbackTitle: string,
  fallbackDescription: string,
): { title: string; description: string } {
  return DAILY_HABIT_TEXT[key]?.[language] ?? { title: fallbackTitle, description: fallbackDescription }
}

export function getLocalizedReferralMilestoneLabel(
  language: LanguageCode,
  target: number,
  fallbackLabel: string,
): string {
  if (language === 'zh') {
    return target >= 10 ? `邀请满 ${target} 位有效好友大奖` : `邀请满 ${target} 位有效好友`
  }
  if (language === 'ms') {
    return target >= 10 ? `Jackpot ${target} Rakan Layak` : `${target} Rakan Layak`
  }
  return fallbackLabel
}

const REWARD_CATEGORY_LABELS: Record<RewardCategory, Record<LanguageCode, string>> = {
  CAT: { en: 'Cat', zh: '猫咪', ms: 'Kucing' },
  DOG: { en: 'Dog', zh: '狗狗', ms: 'Anjing' },
  UNIVERSAL: { en: 'Universal', zh: '通用', ms: 'Universal' },
}

export function getLocalizedRewardCategoryLabel(
  language: LanguageCode,
  category: RewardCategory,
): string {
  return REWARD_CATEGORY_LABELS[category]?.[language] ?? category
}

const REDEMPTION_STATUS_LABELS: Record<RedemptionStatus, Record<LanguageCode, string>> = {
  PENDING: { en: 'Pending', zh: '待审核', ms: 'Menunggu' },
  APPROVED: { en: 'Approved', zh: '已通过', ms: 'Diluluskan' },
  SHIPPED: { en: 'Shipped', zh: '已发货', ms: 'Dihantar' },
  REJECTED: { en: 'Rejected', zh: '已驳回', ms: 'Ditolak' },
}

export function getLocalizedRedemptionStatusLabel(
  language: LanguageCode,
  status: RedemptionStatus,
): string {
  return REDEMPTION_STATUS_LABELS[status]?.[language] ?? status
}

const LEDGER_TYPE_LABELS: Record<string, Record<LanguageCode, string>> = {
  ONBOARDING_TASK: { en: 'Starter Task', zh: '新手任务', ms: 'Tugasan Permulaan' },
  ONBOARDING_BONUS: { en: 'Starter Kit Bonus', zh: '新手任务全勤奖', ms: 'Bonus Kit Permulaan' },
  REFERRAL_QUALIFIED: { en: 'Qualified Referral', zh: '有效好友邀请', ms: 'Rujukan Layak' },
  REFERRAL_MILESTONE: { en: 'Referral Milestone', zh: '邀请里程碑奖励', ms: 'Pencapaian Rujukan' },
  DAILY_HABIT: { en: 'Daily Care Habit', zh: '每日护理习惯', ms: 'Tabiat Penjagaan Harian' },
  DAILY_STREAK: { en: 'Daily Streak Bonus', zh: '连续打卡奖励', ms: 'Bonus Rentetan Harian' },
  REDEMPTION: { en: 'Gift Redemption', zh: '礼品兑换', ms: 'Penebusan Hadiah' },
  REDEMPTION_REFUND: { en: 'Redemption Refund', zh: '兑换退回积分', ms: 'Pulangan Penebusan' },
  ADMIN_ADJUSTMENT: { en: 'Admin Adjustment', zh: '官方积分调整', ms: 'Pelarasan Admin' },
}

export function getLocalizedLedgerTypeLabel(language: LanguageCode, type: string): string {
  return LEDGER_TYPE_LABELS[type]?.[language] ?? type
}

const PET_SPECIES_LABELS: Record<string, Record<LanguageCode, string>> = {
  dog: { en: 'Dog', zh: '狗狗', ms: 'Anjing' },
  cat: { en: 'Cat', zh: '猫咪', ms: 'Kucing' },
  rabbit: { en: 'Rabbit', zh: '兔子', ms: 'Arnab' },
  hamster: { en: 'Hamster', zh: '仓鼠', ms: 'Hamster' },
  bird: { en: 'Bird', zh: '鸟类', ms: 'Burung' },
  other: { en: 'Other', zh: '其他', ms: 'Lain-lain' },
}

export function getLocalizedSpeciesLabel(language: LanguageCode, species: string): string {
  const key = species.trim().toLowerCase()
  return PET_SPECIES_LABELS[key]?.[language] ?? species
}

const MOCHI_LABELS: Record<string, Record<string, Record<LanguageCode, string>>> = {
  ears: {
    cat: { en: 'Cat', zh: '猫咪', ms: 'Kucing' },
    dog: { en: 'Floppy Dog', zh: '垂耳狗', ms: 'Anjing Telinga Labuh' },
    shiba: { en: 'Shiba / Corgi', zh: '柴犬 / 柯基', ms: 'Shiba / Corgi' },
    bunny: { en: 'Bunny', zh: '兔兔', ms: 'Arnab' },
    hamster: { en: 'Hamster', zh: '仓鼠', ms: 'Hamster' },
    bird: { en: 'Birdie', zh: '小鸟', ms: 'Burung' },
  },
  coat: {
    oyen: { en: 'Oyen', zh: '橘猫 Oyen', ms: 'Oyen' },
    cream: { en: 'Milk Tea', zh: '奶茶色', ms: 'Teh Susu' },
    caramel: { en: 'Biscuit', zh: '焦糖饼干', ms: 'Biskut' },
    cocoa: { en: 'Cocoa', zh: '可可棕', ms: 'Koko' },
    mochi: { en: 'Snow Mochi', zh: '雪白麻薯', ms: 'Mochi Salji' },
    sesame: { en: 'Sesame', zh: '黑芝麻', ms: 'Bijan' },
    mist: { en: 'Silver Mist', zh: '银灰雾', ms: 'Kelabu Perak' },
    peach: { en: 'Peach', zh: '蜜桃粉', ms: 'Pic' },
    matcha: { en: 'Matcha', zh: '抹茶绿', ms: 'Matcha' },
    taro: { en: 'Taro', zh: '香芋紫', ms: 'Keladi' },
  },
  pattern: {
    solid: { en: 'Solid', zh: '纯色', ms: 'Polos' },
    tabby: { en: 'Tabby', zh: '虎斑', ms: 'Belang' },
    tuxedo: { en: 'Tuxedo', zh: '奶牛/燕尾服', ms: 'Tuksedo' },
    calico: { en: 'Calico', zh: '三花', ms: 'Calico' },
    spotted: { en: 'Spotted', zh: '斑点', ms: 'Bertompok' },
    shiba: { en: 'Cream Belly', zh: '奶油豆眉', ms: 'Corak Shiba' },
  },
  face: {
    happy: { en: 'Happy', zh: '开心', ms: 'Gembira' },
    joy: { en: 'Joyful', zh: '眯眼笑', ms: 'Ceria' },
    blep: { en: 'Blep', zh: '吐舌卖萌', ms: 'Jelir Lidah' },
    sleepy: { en: 'Sleepy', zh: '犯困', ms: 'Mengantuk' },
    sparkle: { en: 'Starry', zh: '星星眼', ms: 'Bercahaya' },
    grumpy: { en: 'Grumpy', zh: '小傲娇', ms: 'Merajuk' },
    derp: { en: 'Derpy', zh: '呆萌', ms: 'Lucu' },
    love: { en: 'In Love', zh: '爱心眼', ms: 'Suka Sangat' },
  },
  accessory: {
    none: { en: 'None', zh: '无配饰', ms: 'Tiada' },
    bell: { en: 'Bell Collar', zh: '铃铛项圈', ms: 'Loceng' },
    bandana: { en: 'Bandana', zh: '三角巾', ms: 'Bandana' },
    bowtie: { en: 'Bowtie', zh: '小领结', ms: 'Tali Leher Kupu' },
    leaf: { en: 'Sprout Leaf', zh: '小嫩芽', ms: 'Daun Pucuk' },
    flower: { en: 'Daisy', zh: '小雏菊', ms: 'Bunga' },
    star: { en: 'Star Hairpin', zh: '星星发夹', ms: 'Klip Bintang' },
    glasses: { en: 'Glasses', zh: '圆眼镜', ms: 'Cermin Mata' },
  },
  bg: {
    cream: { en: 'Warm Cream', zh: '暖奶油', ms: 'Krim Hangat' },
    tangerine: { en: 'Tangerine', zh: '活力橘', ms: 'Oren Limau' },
    mint: { en: 'Mint', zh: '清新薄荷', ms: 'Pudina' },
    sunny: { en: 'Sunny', zh: '暖阳黄', ms: 'Cerianya' },
    blush: { en: 'Blush', zh: '樱花粉', ms: 'Merah Jambu' },
    sky: { en: 'Sky', zh: '晴空蓝', ms: 'Biru Langit' },
    lavender: { en: 'Lavender', zh: '薰衣草', ms: 'Lavender' },
    espresso: { en: 'Night Sky', zh: '夜空棕', ms: 'Langit Malam' },
  },
}

export function getLocalizedMochiLabel(
  language: LanguageCode,
  group: keyof typeof MOCHI_LABELS,
  id: string,
  fallbackLabel: string,
): string {
  return MOCHI_LABELS[group]?.[id]?.[language] ?? fallbackLabel
}
