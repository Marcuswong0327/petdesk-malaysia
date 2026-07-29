/** PetDesk brand tokens (purple product UI from reference screens) */
export const colors = {
  header: '#2f1b4d',
  primary: '#7c3aed',
  primarySoft: '#a78bfa',
  accentPink: '#ec4899',
  bg: '#ffffff',
  muted: '#6b7280',
  border: '#e5e7eb',
  danger: '#dc2626',
  link: '#3b82f6',
  softBg: '#f3f4f6',
  chip: '#ede9fe',
}

/** Reminder types matching Create To Do bottom sheet */
export const reminderTypes = [
  'Give Medication',
  'Refill Medication',
  'Vaccinations',
  'Gland Expression',
  'Dental Cleaning',
  'Book Appointment',
  'Annual Exam',
  'Bath',
  'Grooming',
  'Nail Trim',
  'Teeth Brushing',
  'Training',
  'Birthday',
  'Buy Food/Supplies',
  'Find Veterinarian',
  'Find Boarder',
  'Find Groomer',
  'Other',
] as const

export type ReminderType = (typeof reminderTypes)[number]

export type ProviderSearchCategory = 'veterinarian' | 'boarder' | 'groomer'

/** Reminder types that open location / near-me provider search */
export const reminderProviderCategory: Partial<Record<string, ProviderSearchCategory>> = {
  'Give Medication': 'veterinarian',
  'Refill Medication': 'veterinarian',
  Vaccinations: 'veterinarian',
  'Gland Expression': 'veterinarian',
  'Dental Cleaning': 'veterinarian',
  'Book Appointment': 'veterinarian',
  'Annual Exam': 'veterinarian',
  'Find Veterinarian': 'veterinarian',
  Bath: 'groomer',
  Grooming: 'groomer',
  'Nail Trim': 'groomer',
  'Teeth Brushing': 'groomer',
  'Find Groomer': 'groomer',
  'Find Boarder': 'boarder',
  Boarding: 'boarder',
}

export const followUpReminders = [
  'None',
  '15 minutes later',
  '30 minutes later',
  '1 hour later',
  '3 hours later',
  '6 hours later',
]

export const locationRadii = ['5 miles', '10 miles', '20 miles', '50 miles'] as const

export const todoColors = ['#7c3aed', '#ec4899', '#14b8a6', '#ef4444', '#6366f1', '#3b82f6', '#9ca3af']
