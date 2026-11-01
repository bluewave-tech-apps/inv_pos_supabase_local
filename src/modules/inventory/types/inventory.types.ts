export interface InventoryItem {
  id: string
  name: string
  sku: string
  barcode?: string | null
  category: string
  price: number
  costPrice: number
  stockQuantity: number
  minStockThreshold: number
  status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'
  updatedAt: string
}

export interface StockMovementRecord {
  id: string
  productId: string
  productName: string
  type: 'INBOUND' | 'OUTBOUND' | 'ADJUSTMENT' | 'RETURN'
  quantity: number
  previousStock: number
  newStock: number
  reference?: string | null
  createdAt: string
}
