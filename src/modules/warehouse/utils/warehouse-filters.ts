export const DELETED_WAREHOUSE_STATUS_CODE = 'DELETED' as const
export const ACTIVE_WAREHOUSE_STATUS_CODE = 'ACTIVE' as const

export const NON_FULFILLABLE_WAREHOUSE_TYPE_CODES = [
  'TRANSIT',
  'RETURNS',
  'QUARANTINE',
] as const

export const ACTIVE_NON_DELETED_WAREHOUSE_WHERE = {
  deletedAt: null,
  warehouseStatus: {
    code: { not: DELETED_WAREHOUSE_STATUS_CODE },
  },
} as const

export const FULFILLABLE_WAREHOUSE_WHERE = {
  ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
  warehouseType: {
    code: { notIn: [...NON_FULFILLABLE_WAREHOUSE_TYPE_CODES] as string[] },
  },
}

export const STRICTLY_ACTIVE_WAREHOUSE_WHERE = {
  deletedAt: null,
  warehouseStatus: {
    code: ACTIVE_WAREHOUSE_STATUS_CODE,
  },
} as const
