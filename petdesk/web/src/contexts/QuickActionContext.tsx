import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, type PetItem, type PetQuota } from '../lib/api'
import {
  parseQuickActionFromSearch,
  stripQuickActionFromSearch,
} from '../lib/quickActionDeepLink'
import { useAuth } from './AuthContext'

export type ActionSheetView = 'quick-logs' | 'reminder-category'

export interface OpenSheetOptions {
  initialView?: ActionSheetView
  defaultDate?: Date
}

interface QuickActionContextValue {
  sheetOpen: boolean
  sheetInitialView: ActionSheetView
  sheetDefaultDate: Date | null
  sheetSessionKey: number
  openSheet: (opts?: OpenSheetOptions) => void
  closeSheet: () => void
  pets: PetItem[]
  petsLoading: boolean
  petQuota: PetQuota
  selectedPetId: string | null
  selectedPet: PetItem | null
  setSelectedPetId: (petId: string | null) => void
}

const PET_STORAGE_KEY = 'petdesk_active_pet_id'

function readStoredPetId(): string | null {
  try {
    return localStorage.getItem(PET_STORAGE_KEY)
  } catch {
    return null
  }
}

const QuickActionContext = createContext<QuickActionContextValue | null>(null)

export function QuickActionProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetInitialView, setSheetInitialView] = useState<ActionSheetView>('quick-logs')
  const [sheetDefaultDate, setSheetDefaultDate] = useState<Date | null>(null)
  const [sheetSessionKey, setSheetSessionKey] = useState(0)
  const [storedPetId, setStoredPetId] = useState<string | null>(() => readStoredPetId())

  const petsQuery = useQuery({
    queryKey: ['pets'],
    queryFn: () => api.getPets(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  })

  const pets = petsQuery.data?.items ?? []
  const ownedCount = pets.filter((p) => (p.accessRole ?? 'OWNER') === 'OWNER').length
  const fallbackPlan = (user?.plan ?? 'FREE').toUpperCase()
  const fallbackEffectiveLimit = fallbackPlan === 'PRO' || fallbackPlan === 'PLUS' ? 15 : 2
  const petQuota: PetQuota = petsQuery.data?.quota ?? {
    ownedCount,
    freeLimit: 2,
    plusLimit: 15,
    effectiveLimit: fallbackEffectiveLimit,
    plan: fallbackPlan,
    canAddMore: ownedCount < fallbackEffectiveLimit,
  }

  // Derive active pet cleanly during render (AGENTS.md Section 4 — no useEffect mirroring)
  const matchedPet =
    pets.find((p) => p.id === storedPetId) ?? (pets.length > 0 ? pets[0] : null)
  const selectedPetId = matchedPet?.id ?? null

  const setSelectedPetId = (petId: string | null) => {
    setStoredPetId(petId)
    try {
      if (petId) {
        localStorage.setItem(PET_STORAGE_KEY, petId)
      } else {
        localStorage.removeItem(PET_STORAGE_KEY)
      }
    } catch {
      // ignore storage failure
    }
  }

  const openSheet = useCallback((opts?: OpenSheetOptions) => {
    setSheetInitialView(opts?.initialView ?? 'quick-logs')
    setSheetDefaultDate(opts?.defaultDate ?? null)
    setSheetSessionKey((k) => k + 1)
    setSheetOpen(true)
  }, [])

  const closeSheet = useCallback(() => {
    setSheetOpen(false)
  }, [])

  // External browser URL deep-link sync (?action=quick-log | ?action=reminder) (AGENTS.md 4.6)
  useEffect(() => {
    if (isLoading || !isAuthenticated) return
    const actionView = parseQuickActionFromSearch(location.search)
    if (!actionView) return
    openSheet({ initialView: actionView })
    const cleanedSearch = stripQuickActionFromSearch(location.search)
    navigate(`${location.pathname}${cleanedSearch}${location.hash}`, { replace: true })
  }, [isAuthenticated, isLoading, location.hash, location.pathname, location.search, navigate, openSheet])

  return (
    <QuickActionContext.Provider
      value={{
        sheetOpen,
        sheetInitialView,
        sheetDefaultDate,
        sheetSessionKey,
        openSheet,
        closeSheet,
        pets,
        petsLoading: petsQuery.isLoading,
        petQuota,
        selectedPetId,
        selectedPet: matchedPet,
        setSelectedPetId,
      }}
    >
      {children}
    </QuickActionContext.Provider>
  )
}

export function useQuickAction(): QuickActionContextValue {
  const ctx = useContext(QuickActionContext)
  if (!ctx) throw new Error('useQuickAction must be used inside QuickActionProvider')
  return ctx
}
