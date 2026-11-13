import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function SalesChannelErrorFallback({
  error,
  reset,
}: {
  error: Error
  reset?: () => void
}) {
  const { t } = useTranslation('sales-channels')
  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Card className="border-destructive/40 bg-destructive/5">
        <CardHeader className="flex flex-row items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-destructive" />
          <CardTitle className="text-base">
            {t('errorBoundary.title', { defaultValue: 'Sales Channels Module Error' })}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {error?.message ||
              t('errorBoundary.description', {
                defaultValue:
                  'An unexpected error occurred while loading Sales Channels data.',
              })}
          </p>
          {reset && (
            <Button variant="outline" size="sm" onClick={reset} className="gap-2">
              <RotateCcw className="h-4 w-4" />
              {t('common.retry', { defaultValue: 'Retry' })}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

