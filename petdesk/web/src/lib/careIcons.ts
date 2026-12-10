import {
  ActivityIcon,
  BandageIcon,
  BathBubbleIcon,
  CutePoopIcon,
  DewormingIcon,
  FleaIcon,
  FoodBowlIcon,
  GroomingSparkleIcon,
  NailsClipperIcon,
  PawHeartIcon,
  PawWalkIcon,
  PillIcon,
  StethoscopeIcon,
  SyringeIcon,
  TickShieldIcon,
  UrineDropsIcon,
  VetCalendarIcon,
  VomitDropIcon,
  WeightScaleIcon,
  type PetColorIconComponent,
} from '../components/Icons/PetColorIcons'
import type { ReminderCategory } from './api'

export const ICON_MAP: Record<string, PetColorIconComponent> = {
  'shield-alert': DewormingIcon,
  bug: FleaIcon,
  'bug-off': TickShieldIcon,
  utensils: FoodBowlIcon,
  'alert-triangle': CutePoopIcon,
  droplet: VomitDropIcon,
  droplets: UrineDropsIcon,
  sparkles: GroomingSparkleIcon,
  footprints: PawWalkIcon,
  scissors: NailsClipperIcon,
  pill: PillIcon,
  bath: BathBubbleIcon,
  bandage: BandageIcon,
  activity: ActivityIcon,
  heart: PawHeartIcon,
  stethoscope: StethoscopeIcon,
  scale: WeightScaleIcon,
  syringe: SyringeIcon,
  'calendar-clock': VetCalendarIcon,
}

export const CATEGORY_TO_ICON_KEY: Record<string, string> = {
  deworming: 'shield-alert',
  flea: 'bug',
  food: 'utensils',
  feces: 'alert-triangle',
  tick: 'bug-off',
  vomit: 'droplet',
  urine: 'droplets',
  grooming: 'sparkles',
  walk: 'footprints',
  nails: 'scissors',
}

export const CUSTOM_ICON_CHOICES = [
  { key: 'sparkles', label: 'General' },
  { key: 'bath', label: 'Bath' },
  { key: 'pill', label: 'Supplement' },
  { key: 'droplet', label: 'Drops' },
  { key: 'activity', label: 'Activity' },
  { key: 'bandage', label: 'Care' },
  { key: 'heart', label: 'Health' },
  { key: 'stethoscope', label: 'Checkup' },
] as const

export const CUSTOM_COLOR_CHOICES = [
  '#F5842B',
  '#66C5BD',
  '#C99214',
  '#E85D75',
  '#DF711B',
  '#52B2AA',
] as const

export interface ReminderCategoryMeta {
  key: ReminderCategory
  label: string
  defaultTitle: string
  icon: PetColorIconComponent
  tint: string
  bg: string
}

export const REMINDER_CATEGORY_META: ReminderCategoryMeta[] = [
  {
    key: 'weight',
    label: 'Weight',
    defaultTitle: 'Weight Check',
    icon: WeightScaleIcon,
    tint: '#9B63F8',
    bg: 'rgba(155, 99, 248, 0.14)',
  },
  {
    key: 'vaccine',
    label: 'Vaccine',
    defaultTitle: 'Vaccination',
    icon: SyringeIcon,
    tint: '#2AA89E',
    bg: 'rgba(42, 168, 158, 0.16)',
  },
  {
    key: 'appointment',
    label: 'Appointment',
    defaultTitle: 'Vet Appointment',
    icon: VetCalendarIcon,
    tint: '#F5842B',
    bg: 'rgba(245, 132, 43, 0.15)',
  },
  {
    key: 'medication',
    label: 'Medication',
    defaultTitle: 'Give Medication',
    icon: PillIcon,
    tint: '#E69B14',
    bg: 'rgba(246, 206, 91, 0.22)',
  },
]

export function getCareIcon(iconKey: string): PetColorIconComponent {
  return ICON_MAP[iconKey] ?? GroomingSparkleIcon
}

export function getCareIconForLog(
  categoryKey: string,
  customIconKey?: string | null,
): PetColorIconComponent {
  if (customIconKey && ICON_MAP[customIconKey]) {
    return ICON_MAP[customIconKey]
  }
  const mappedKey = CATEGORY_TO_ICON_KEY[categoryKey]
  return mappedKey ? getCareIcon(mappedKey) : GroomingSparkleIcon
}

export function getReminderCategoryMeta(key: ReminderCategory): ReminderCategoryMeta {
  return REMINDER_CATEGORY_META.find((m) => m.key === key) ?? REMINDER_CATEGORY_META[0]
}
