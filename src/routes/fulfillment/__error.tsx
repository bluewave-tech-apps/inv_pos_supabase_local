/**
 * Fulfillment Route Global Error Boundary & Empty State Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T085
 * @module routes/fulfillment/__error
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RotateCcw, Home, Truck } from 'lucide-react';

export interface FulfillmentErrorBoundaryProps {
  error?: Error | null;
  reset?: () => void;
  title?: string;
  description?: string;
}

export function FulfillmentErrorBoundary({
  error,
  reset,
  title,
  description,
}: FulfillmentErrorBoundaryProps) {
  const { t } = useTranslation('fulfillment');
  const resolvedTitle = title ?? t('errorBoundary.defaultTitle');
  const resolvedDescription = description ?? t('errorBoundary.defaultDescription');

  return (
    <div className="p-8 max-w-xl mx-auto my-12">
      <Card className="border-destructive/30 shadow-lg">
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-2">
            <AlertCircle className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl text-destructive font-bold">{resolvedTitle}</CardTitle>
          <CardDescription className="text-sm">{resolvedDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-2">
          {error?.message && (
            <div className="p-3 bg-muted rounded-md text-xs font-mono text-muted-foreground overflow-x-auto border" dir="ltr">
              {error.message}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            {reset && (
              <Button onClick={reset} variant="default" size="sm" className="gap-1.5">
                <RotateCcw className="w-4 h-4" /> {t('errorBoundary.tryAgain')}
              </Button>
            )}
            <Link to="/fulfillment">
              <Button variant="outline" size="sm" className="gap-1.5 w-full sm:w-auto">
                <Truck className="w-4 h-4" /> {t('errorBoundary.fulfillmentDashboard')}
              </Button>
            </Link>
            <Link to="/">
              <Button variant="ghost" size="sm" className="gap-1.5 w-full sm:w-auto">
                <Home className="w-4 h-4" /> {t('errorBoundary.mainHome')}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default FulfillmentErrorBoundary;
