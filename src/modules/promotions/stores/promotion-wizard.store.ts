import { create } from 'zustand'
import type {
  PromotionChannelType,
  PromotionDiscountAllocationType,
  PromotionReturnPolicy,
  PromotionType,
} from '../types/promotions.types'
import type { ConditionGroupInput } from '../schemas/condition.schema'
import type { RewardInput } from '../schemas/reward.schema'

export interface PromotionWizardState {
  step: number
  code: string
  name: string
  description: string
  promotionType: PromotionType
  priority: number
  isStackable: boolean
  isExclusive: boolean
  stackingGroup: string
  validFrom: string
  validTo: string
  maxTotalUses: string
  maxUsesPerCustomer: string
  maxTotalDiscountBudget: string
  returnPolicy: PromotionReturnPolicy
  allocationType: PromotionDiscountAllocationType
  discountCapAmount: string
  channels: PromotionChannelType[]
  includedSalesChannelIds: string[]
  excludedSalesChannelIds: string[]
  conditionGroup: ConditionGroupInput
  rewards: RewardInput[]
  setField: <K extends keyof PromotionWizardState>(
    key: K,
    value: PromotionWizardState[K]
  ) => void
  toggleChannel: (channel: PromotionChannelType) => void
  toggleIncludedSalesChannel: (salesChannelId: string) => void
  toggleExcludedSalesChannel: (salesChannelId: string) => void
  reset: () => void
}

const initialState = {
  step: 1,
  code: '',
  name: '',
  description: '',
  promotionType: 'PERCENTAGE_DISCOUNT' as PromotionType,
  priority: 100,
  isStackable: false,
  isExclusive: false,
  stackingGroup: '',
  validFrom: new Date().toISOString().slice(0, 16),
  validTo: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 16),
  maxTotalUses: '',
  maxUsesPerCustomer: '',
  maxTotalDiscountBudget: '',
  returnPolicy: 'RECALCULATE_ELIGIBILITY' as PromotionReturnPolicy,
  allocationType: 'PROPORTIONAL_INVOICE' as PromotionDiscountAllocationType,
  discountCapAmount: '',
  channels: ['POS', 'ONLINE_STORE'] as PromotionChannelType[],
  includedSalesChannelIds: [] as string[],
  excludedSalesChannelIds: [] as string[],
  conditionGroup: {
    logicalOperator: 'AND' as const,
    sortOrder: 0,
    conditions: [],
    childGroups: [],
  },
  rewards: [
    {
      rewardType: 'PERCENTAGE',
      targetType: 'ENTIRE_CART',
      discountPercent: 10,
      sortOrder: 0,
    },
  ] as RewardInput[],
}

export const usePromotionWizardStore = create<PromotionWizardState>((set) => ({
  ...initialState,
  setField: (key, value) => set((state) => ({ ...state, [key]: value })),
  toggleChannel: (channel) =>
    set((state) => {
      const exists = state.channels.includes(channel)
      return {
        channels: exists
          ? state.channels.filter((c) => c !== channel)
          : [...state.channels, channel],
      }
    }),
  toggleIncludedSalesChannel: (salesChannelId) =>
    set((state) => {
      const exists = state.includedSalesChannelIds.includes(salesChannelId)
      return {
        includedSalesChannelIds: exists
          ? state.includedSalesChannelIds.filter((id) => id !== salesChannelId)
          : [...state.includedSalesChannelIds, salesChannelId],
        excludedSalesChannelIds: state.excludedSalesChannelIds.filter(
          (id) => id !== salesChannelId
        ),
      }
    }),
  toggleExcludedSalesChannel: (salesChannelId) =>
    set((state) => {
      const exists = state.excludedSalesChannelIds.includes(salesChannelId)
      return {
        excludedSalesChannelIds: exists
          ? state.excludedSalesChannelIds.filter((id) => id !== salesChannelId)
          : [...state.excludedSalesChannelIds, salesChannelId],
        includedSalesChannelIds: state.includedSalesChannelIds.filter(
          (id) => id !== salesChannelId
        ),
      }
    }),
  reset: () => set({ ...initialState }),
}))

