/**
 * Public Fleetbase Webhook Ingestion API Route
 * Feature: 020-fulfillment-shipment-management
 * Task: T065
 * @module routes/api/webhooks/fleetbase
 */

import { createFileRoute } from '@tanstack/react-router';
import { defaultSecurityHeaders } from '@/lib/security/headers';

export const Route = createFileRoute('/api/webhooks/fleetbase')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const rawText = await request.text();
          const signatureHeader =
            request.headers.get('x-fleetbase-signature') ||
            request.headers.get('x-signature') ||
            request.headers.get('signature');

          const { fleetbaseWebhookService } = await import(
            '@/modules/fulfillment/services/fleetbase-webhook.service'
          );

          const result = await fleetbaseWebhookService.processInboundWebhook({
            rawPayload: rawText,
            signatureHeader,
          });

          return new Response(JSON.stringify(result), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ...defaultSecurityHeaders,
            },
          });
        } catch (err: any) {
          const message = err?.message || 'Failed to process Fleetbase webhook';
          const isAuthError =
            typeof message === 'string' &&
            (message.startsWith('UNAUTHORIZED_WEBHOOK:') ||
              message.toLowerCase().includes('signature'));
          return new Response(
            JSON.stringify({
              error: message,
            }),
            {
              status: isAuthError ? 401 : 400,
              headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store, no-cache, must-revalidate, private',
                ...defaultSecurityHeaders,
              },
            }
          );
        }
      },
    },
  },
});
