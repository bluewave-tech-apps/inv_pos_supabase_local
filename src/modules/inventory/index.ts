/**
 * Inventory Module Barrel Export
 * Feature: 006-inventory-items-tracking (T072)
 */

// Schemas
export * from './schemas/inventory-item.schema'
export * from './schemas/inventory-warehouse.schema'
export * from './schemas/inventory-reorder.schema'
export * from './schemas/inventory-storage.schema'
export * from './schemas/inventory-tracking.schema'
export * from './schemas/inventory-serial.schema'
export * from './schemas/inventory-documents.schema'
export * from './schemas/inventory-audit.schema'

// Types
export * from './types/inventory-items.types'
export * from './types/inventory-warehouse.types'
export * from './types/inventory-reorder.types'
export * from './types/inventory-storage.types'
export * from './types/inventory-tracking.types'
export * from './types/inventory-serial.types'
export * from './types/inventory-documents.types'
export * from './types/inventory-audit.types'

// Services
export * from './services/inventory-audit.service'
export * from './services/inventory-items.service'
export * from './services/inventory-warehouse.service'
export * from './services/inventory-reorder.service'
export * from './services/inventory-storage.service'
export * from './services/inventory-batch.service'
export * from './services/inventory-serial.service'
export * from './services/inventory-documents.service'
export * from './services/inventory-audit-query.service'

// Server Functions
export * from './api/inventory-items.server'
export * from './api/inventory-warehouse.server'
export * from './api/inventory-reorder.server'
export * from './api/inventory-storage.server'
export * from './api/inventory-tracking.server'
export * from './api/inventory-serials.server'
export * from './api/inventory-documents.server'
export * from './api/inventory-audit.server'

// TanStack Query Hooks
export * from './queries/useInventoryItems'
export * from './queries/useInventoryWarehouses'
export * from './queries/useInventoryReorder'
export * from './queries/useInventoryStorage'
export * from './queries/useInventoryBatches'
export * from './queries/useInventorySerials'
export * from './queries/useInventoryDocuments'
export * from './queries/useInventoryAudit'

// Zustand Stores
export * from './stores/inventory-items.store'

// Components
export * from './components/InventoryItemsTable'
export * from './components/InventoryItemForm'
export * from './components/WarehouseAssignmentMatrix'
export * from './components/ReorderPolicyEditor'
export * from './components/StorageConstraintModal'
export * from './components/TrackingPolicySettings'
export * from './components/BatchRegistryTable'
export * from './components/SerialRegistryTable'
export * from './components/ComplianceDocumentList'
export * from './components/InventoryAuditHistoryTable'

// Stock Balance Engine Re-Exports (Feature 007 - Modular Backwards Compatibility)
export * from '@/modules/stock-balance'
