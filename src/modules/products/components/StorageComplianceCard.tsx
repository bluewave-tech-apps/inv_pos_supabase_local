import React from 'react'
import {
  Thermometer,
  Snowflake,
  ShieldAlert,
  Calendar,
  Layers,
  Hash,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import type { ProductDetailDto } from '../types/products.types'

interface StorageComplianceCardProps {
  product: ProductDetailDto
}

export function StorageComplianceCard({ product }: StorageComplianceCardProps) {
  const isColdChain = product.requiresRefrigeration
  const hasTempRange =
    product.minStorageTemp !== null &&
    product.minStorageTemp !== undefined &&
    product.maxStorageTemp !== null &&
    product.maxStorageTemp !== undefined

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b pb-3">
        <div className="flex items-center gap-2">
          {isColdChain ? (
            <Snowflake className="h-5 w-5 text-blue-500" />
          ) : (
            <Thermometer className="h-5 w-5 text-primary" />
          )}
          <h3 className="text-sm font-semibold tracking-wide uppercase text-foreground">
            Storage Compliance & Traceability
          </h3>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isColdChain
              ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
              : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
          }`}
        >
          {isColdChain ? (
            <>
              <Snowflake className="h-3 w-3" /> Cold Chain Required
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3 w-3" /> Ambient / Dry Storage
            </>
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
        {/* Cold Chain & Temperature */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Thermometer className="h-3 w-3" /> Temperature Range
          </span>
          <p className="font-semibold text-foreground font-mono">
            {hasTempRange
              ? `${product.minStorageTemp}°C to ${product.maxStorageTemp}°C`
              : isColdChain
              ? 'Unspecified'
              : 'Room Temperature'}
          </p>
        </div>

        {/* Fragile */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <ShieldAlert className="h-3 w-3" /> Fragility Classification
          </span>
          <p className="font-semibold text-foreground">
            {product.isFragile ? (
              <span className="text-amber-600 flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" /> Fragile Handling
              </span>
            ) : (
              'Standard Packaging'
            )}
          </p>
        </div>

        {/* Storage Condition */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground block">Storage Protocol</span>
          <p className="font-semibold text-foreground">
            {product.storageConditionName || 'Default Warehouse Spec'}
          </p>
        </div>

        {/* Expiration Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3 w-3" /> Expiration Date
          </span>
          <p className="font-semibold text-foreground">
            {product.trackExpiration ? (
              <span className="text-primary font-medium">Mandatory Tracking</span>
            ) : (
              <span className="text-muted-foreground font-normal">Not Enforced</span>
            )}
          </p>
        </div>

        {/* Batch / Lot Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Layers className="h-3 w-3" /> Batch / Lot Control
          </span>
          <p className="font-semibold text-foreground">
            {product.trackBatchLot ? (
              <span className="text-primary font-medium">Batch Assigned</span>
            ) : (
              <span className="text-muted-foreground font-normal">Not Enforced</span>
            )}
          </p>
        </div>

        {/* Serial Number Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Hash className="h-3 w-3" /> Serial Number Control
          </span>
          <p className="font-semibold text-foreground">
            {product.trackSerialNumber ? (
              <span className="text-primary font-medium">Serialized Item</span>
            ) : (
              <span className="text-muted-foreground font-normal">Not Enforced</span>
            )}
          </p>
        </div>
      </div>
    </Card>
  )
}

