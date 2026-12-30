import React from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
            {t('products.storageCard.title')}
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
              <Snowflake className="h-3 w-3" /> {t('products.storageCard.coldChainRequired')}
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3 w-3" /> {t('products.storageCard.ambientStorage')}
            </>
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
        {/* Cold Chain & Temperature */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Thermometer className="h-3 w-3" /> {t('products.storageCard.temperatureRange')}
          </span>
          <p className="font-semibold text-foreground font-mono">
            {hasTempRange
              ? t('products.storageCard.tempRangeValue', {
                  min: product.minStorageTemp,
                  max: product.maxStorageTemp,
                })
              : isColdChain
              ? t('products.storageCard.unspecified')
              : t('products.storageCard.roomTemperature')}
          </p>
        </div>

        {/* Fragile */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <ShieldAlert className="h-3 w-3" /> {t('products.storageCard.fragilityClassification')}
          </span>
          <p className="font-semibold text-foreground">
            {product.isFragile ? (
              <span className="text-amber-600 flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" /> {t('products.storageCard.fragileHandling')}
              </span>
            ) : (
              t('products.storageCard.standardPackaging')
            )}
          </p>
        </div>

        {/* Storage Condition */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground block">{t('products.storageCard.storageProtocol')}</span>
          <p className="font-semibold text-foreground">
            {product.storageConditionName || t('products.storageCard.defaultWarehouseSpec')}
          </p>
        </div>

        {/* Expiration Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3 w-3" /> {t('products.storageCard.expirationDate')}
          </span>
          <p className="font-semibold text-foreground">
            {product.trackExpiration ? (
              <span className="text-primary font-medium">{t('products.storageCard.mandatoryTracking')}</span>
            ) : (
              <span className="text-muted-foreground font-normal">{t('products.storageCard.notEnforced')}</span>
            )}
          </p>
        </div>

        {/* Batch / Lot Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Layers className="h-3 w-3" /> {t('products.storageCard.batchLotControl')}
          </span>
          <p className="font-semibold text-foreground">
            {product.trackBatchLot ? (
              <span className="text-primary font-medium">{t('products.storageCard.batchAssigned')}</span>
            ) : (
              <span className="text-muted-foreground font-normal">{t('products.storageCard.notEnforced')}</span>
            )}
          </p>
        </div>

        {/* Serial Number Tracking */}
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Hash className="h-3 w-3" /> {t('products.storageCard.serialNumberControl')}
          </span>
          <p className="font-semibold text-foreground">
            {product.trackSerialNumber ? (
              <span className="text-primary font-medium">{t('products.storageCard.serializedItem')}</span>
            ) : (
              <span className="text-muted-foreground font-normal">{t('products.storageCard.notEnforced')}</span>
            )}
          </p>
        </div>
      </div>
    </Card>
  )
}

