export const DELETED_WAREHOUSE_STATUS_CODE = 'DELETED' as const

export const ACTIVE_NON_DELETED_WAREHOUSE_WHERE = {
  deletedAt: null,
  warehouseStatus: {
    code: { not: DELETED_WAREHOUSE_STATUS_CODE },
  },
} as const
