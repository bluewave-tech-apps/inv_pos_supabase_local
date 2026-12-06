/**
 * Pricing Simulator Form Component
 * Feature: 012-price-list-engine (US7: T066)
 *
 * Interactive input form allowing pricing analysts to simulate pricing resolution
 * across all commercial dimensions (Customer, Channel, Store, Branch, Terminal, Time).
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sliders, Play, RotateCcw } from 'lucide-react'
import type { PricingResolutionContext } from '../types/pricing.types'

interface PricingSimulatorFormProps {
  onSimulate: (context: PricingResolutionContext) => void
  isLoading?: boolean
}

export const PricingSimulatorForm: React.FC<PricingSimulatorFormProps> = ({
  onSimulate,
  isLoading,
}) => {
  const { t } = useTranslation('pricing')
  const [productId, setProductId] = useState('1')
  const [productVariantId, setProductVariantId] = useState('')
  const [unitOfMeasureId, setUnitOfMeasureId] = useState('1')
  const [quantity, setQuantity] = useState('1.0000')
  const [customerId, setCustomerId] = useState('')
  const [salesChannelId, setSalesChannelId] = useState('ALL')
  const [branchId, setBranchId] = useState('')
  const [storeId, setStoreId] = useState('')
  const [posTerminalId, setPosTerminalId] = useState('')
  const [transactionTimestamp, setTransactionTimestamp] = useState(
    new Date().toISOString().slice(0, 16)
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const context: PricingResolutionContext = {
      companyId: '1',
      productId: productId.trim(),
      productVariantId: productVariantId.trim() || undefined,
      unitOfMeasureId: unitOfMeasureId.trim(),
      quantity: quantity.trim() || '1.0000',
      customerId: customerId.trim() || undefined,
      salesChannelId: salesChannelId !== 'ALL' ? salesChannelId : undefined,
      branchId: branchId.trim() || undefined,
      storeId: storeId.trim() || undefined,
      posTerminalId: posTerminalId.trim() || undefined,
      transactionTimestamp: new Date(transactionTimestamp).toISOString(),
    }

    onSimulate(context)
  }

  const handleReset = () => {
    setProductId('1')
    setProductVariantId('')
    setUnitOfMeasureId('1')
    setQuantity('1.0000')
    setCustomerId('')
    setSalesChannelId('ALL')
    setBranchId('')
    setStoreId('')
    setPosTerminalId('')
    setTransactionTimestamp(new Date().toISOString().slice(0, 16))
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">{t('simulator.title')}</CardTitle>
          </div>
          <Button variant="ghost" size="sm" onClick={handleReset} className="h-7 text-xs">
            <RotateCcw className="h-3.5 w-3.5 me-1" /> {t('common.reset')}
          </Button>
        </div>
        <CardDescription className="text-xs">
          {t('simulator.description')}
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4">
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Product & Variant */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="sim-product" className="text-xs">
                {t('simulator.productIdLabel')}
              </Label>
              <Input
                id="sim-product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                placeholder={t('simulator.productIdPlaceholder')}
                required
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-variant" className="text-xs">
                {t('simulator.variantIdLabel')}
              </Label>
              <Input
                id="sim-variant"
                value={productVariantId}
                onChange={(e) => setProductVariantId(e.target.value)}
                placeholder={t('simulator.variantIdPlaceholder')}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-uom" className="text-xs">
                {t('simulator.uomIdLabel')}
              </Label>
              <Input
                id="sim-uom"
                value={unitOfMeasureId}
                onChange={(e) => setUnitOfMeasureId(e.target.value)}
                placeholder={t('simulator.uomIdPlaceholder')}
                required
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-qty" className="text-xs">
                {t('simulator.quantityLabel')}
              </Label>
              <Input
                id="sim-qty"
                type="number"
                step="any"
                min="0.0001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={t('simulator.quantityPlaceholder')}
                required
                className="mt-1 h-8 text-xs"
              />
            </div>
          </div>

          {/* Scope Dimensions */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="sim-customer" className="text-xs">
                {t('simulator.customerIdLabel')}
              </Label>
              <Input
                id="sim-customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder={t('simulator.customerIdPlaceholder')}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-terminal" className="text-xs">
                {t('simulator.posTerminalLabel')}
              </Label>
              <Input
                id="sim-terminal"
                value={posTerminalId}
                onChange={(e) => setPosTerminalId(e.target.value)}
                placeholder={t('simulator.posTerminalPlaceholder')}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-store" className="text-xs">
                {t('simulator.storeIdLabel')}
              </Label>
              <Input
                id="sim-store"
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                placeholder={t('simulator.storeIdPlaceholder')}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="sim-branch" className="text-xs">
                {t('simulator.branchIdLabel')}
              </Label>
              <Input
                id="sim-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                placeholder={t('simulator.branchIdPlaceholder')}
                className="mt-1 h-8 text-xs"
              />
            </div>
          </div>

          {/* Channel & Timestamp */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">{t('simulator.salesChannelLabel')}</Label>
              <Select value={salesChannelId} onValueChange={setSalesChannelId}>
                <SelectTrigger className="mt-1 h-8 text-xs">
                  <SelectValue placeholder={t('channels.ALL')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('channels.ALL')}</SelectItem>
                  <SelectItem value="POS">{t('channels.POS')}</SelectItem>
                  <SelectItem value="ECOMMERCE">{t('channels.ECOMMERCE')}</SelectItem>
                  <SelectItem value="WHOLESALE">{t('channels.WHOLESALE')}</SelectItem>
                  <SelectItem value="DIRECT_SALES">{t('channels.DIRECT_SALES')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="sim-time" className="text-xs">
                {t('simulator.timestampLabel')}
              </Label>
              <Input
                id="sim-time"
                type="datetime-local"
                value={transactionTimestamp}
                onChange={(e) => setTransactionTimestamp(e.target.value)}
                className="mt-1 h-8 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={isLoading} className="gap-1.5 h-8 text-xs">
              <Play className="h-3.5 w-3.5" />
              {isLoading ? t('simulator.simulatingBtn') : t('simulator.runBtn')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
