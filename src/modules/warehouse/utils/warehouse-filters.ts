export const DELETED_WAREHOUSE_STATUS_CODE = 'DELETED' as const
export const ACTIVE_WAREHOUSE_STATUS_CODE = 'ACTIVE' as const

export const ACTIVE_NON_DELETED_WAREHOUSE_WHERE = {
  deletedAt: null,
  warehouseStatus: {
    code: { not: DELETED_WAREHOUSE_STATUS_CODE },
  },
} as const

export const STRICTLY_ACTIVE_WAREHOUSE_WHERE = {
  deletedAt: null,
  warehouseStatus: {
    code: ACTIVE_WAREHOUSE_STATUS_CODE,
  },
} as const
