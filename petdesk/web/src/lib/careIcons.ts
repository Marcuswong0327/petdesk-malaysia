import {
  Activity,
  AlertTriangle,
  Bandage,
  Bath,
  Bug,
  BugOff,
  CalendarClock,
  Droplet,
  Droplets,
  Footprints,
  Heart,
  Pill,
  Scale,
  Scissors,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Syringe,
  Utensils,
  type LucideIcon,
} from 'lucide-react'
import type { ReminderCategory } from './api'

export const ICON_MAP: Record<string, LucideIcon> = {
  'shield-alert': ShieldAlert,
  bug: Bug,
  'bug-off': BugOff,
  utensils: Utensils,
  'alert-triangle': AlertTriangle,
  droplet: Droplet,
  droplets: Droplets,
  sparkles: Sparkles,
  footprints: Footprints,
  scissors: Scissors,
  pill: Pill,
  bath: Bath,
  bandage: Bandage,
  activity: Activity,
  heart: Heart,
  stethoscope: Stethoscope,
  scale: Scale,
  syringe: Syringe,
  'calendar-clock': CalendarClock,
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
  icon: LucideIcon
  tint: string
  bg: string
}

export const REMINDER_CATEGORY_META: ReminderCategoryMeta[] = [
  {
    key: 'weight',
    label: 'Weight',
    defaultTitle: 'Weight Check',
    icon: Scale,
    tint: '#E85D75',
    bg: 'rgba(232, 93, 117, 0.14)',
  },
  {
    key: 'vaccine',
    label: 'Vaccine',
    defaultTitle: 'Vaccination',
    icon: Syringe,
    tint: '#52B2AA',
    bg: 'rgba(102, 197, 189, 0.18)',
  },
  {
    key: 'appointment',
    label: 'Appointment',
    defaultTitle: 'Vet Appointment',
    icon: CalendarClock,
    tint: '#F5842B',
    bg: 'rgba(245, 132, 43, 0.15)',
  },
  {
    key: 'medication',
    label: 'Medication',
    defaultTitle: 'Give Medication',
    icon: Pill,
    tint: '#C99214',
    bg: 'rgba(246, 206, 91, 0.25)',
  },
]

export function getCareIcon(iconKey: string): LucideIcon {
  return ICON_MAP[iconKey] ?? Sparkles
}

export function getReminderCategoryMeta(key: ReminderCategory): ReminderCategoryMeta {
  return REMINDER_CATEGORY_META.find((m) => m.key === key) ?? REMINDER_CATEGORY_META[0]
}
