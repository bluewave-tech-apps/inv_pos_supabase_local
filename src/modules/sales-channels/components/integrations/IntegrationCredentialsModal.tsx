import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, ShieldCheck, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  upsertIntegrationServerFn,
  rotateIntegrationSecretServerFn,
  testIntegrationConnectionServerFn,
} from '../../api/sales-channels-integrations.api'
import type { MaskedIntegrationDto } from '../../services/sales-channel-integration.service'

interface IntegrationCredentialsModalProps {
  channelId: string
  integration: MaskedIntegrationDto | null
  isOpen: boolean
  onClose: () => void
}

export function IntegrationCredentialsModal({
  channelId,
  integration,
  isOpen,
  onClose,
}: IntegrationCredentialsModalProps) {
  const queryClient = useQueryClient()

  const [provider, setProvider] = useState(integration?.provider ?? 'CUSTOM_WEBHOOK')
  const [externalAccountId, setExternalAccountId] = useState(integration?.externalAccountId ?? '')
  const [externalStoreId, setExternalStoreId] = useState(integration?.externalStoreId ?? '')

  // Credentials fields (partial update: only sent if typed)
  const [apiKey, setApiKey] = useState('')
  const [apiSecret, setApiSecret] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')

  const [clearFields, setClearFields] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)

  React.useEffect(() => {
    if (integration) {
      setProvider(integration.provider)
      setExternalAccountId(integration.externalAccountId)
      setExternalStoreId(integration.externalStoreId ?? '')
    } else {
      setProvider('CUSTOM_WEBHOOK')
      setExternalAccountId('')
      setExternalStoreId('')
    }
    setApiKey('')
    setApiSecret('')
    setAccessToken('')
    setWebhookSecret('')
    setClearFields([])
    setErrorMessage(null)
    setTestResult(null)
  }, [integration, isOpen])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const creds: Record<string, string> = {}
      if (apiKey) creds.apiKey = apiKey
      if (apiSecret) creds.apiSecret = apiSecret
      if (accessToken) creds.accessToken = accessToken
      if (webhookSecret) creds.webhookSecret = webhookSecret

      return upsertIntegrationServerFn({
        data: {
          channelId,
          provider: provider.toUpperCase(),
          externalAccountId: externalAccountId || 'default',
          externalStoreId: externalStoreId || null,
          syncSettings: integration?.syncSettings ?? {},
          credentials: Object.keys(creds).length > 0 ? creds : undefined,
          clearCredentialFields: (clearFields.length > 0 ? clearFields : undefined) as any,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-channels', 'integrations', channelId] })
      onClose()
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || 'Failed to save integration credentials.')
    },
  })

  const rotateMutation = useMutation({
    mutationFn: async () => {
      if (!integration) return
      return rotateIntegrationSecretServerFn({
        data: {
          channelId,
          integrationId: integration.id,
          newKeyVersion: integration.encryptionKeyVersion + 1,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-channels', 'integrations', channelId] })
      setTestResult({ success: true, message: 'Encryption secret key rotated successfully.' })
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || 'Failed to rotate secret.')
    },
  })

  const testMutation = useMutation({
    mutationFn: async () => {
      if (!integration) return
      return testIntegrationConnectionServerFn({
        data: {
          channelId,
          integrationId: integration.id,
        },
      })
    },
    onSuccess: (res: any) => {
      setTestResult(res)
      queryClient.invalidateQueries({ queryKey: ['sales-channels', 'integrations', channelId] })
    },
    onError: (err: any) => {
      setTestResult({ success: false, message: err?.message || 'Connection test failed.' })
    },
  })

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            {integration ? `Configure ${integration.provider} Integration` : 'Add Marketplace Integration'}
          </DialogTitle>
          <DialogDescription>
            Credentials are encrypted with AES-256-GCM at rest. Masked key hints ensure secrets are write-only.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {errorMessage && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {errorMessage}
            </div>
          )}
          {testResult && (
            <div
              className={`rounded-md p-3 text-sm ${
                testResult.success ? 'bg-emerald-50 text-emerald-800' : 'bg-destructive/15 text-destructive'
              }`}
            >
              {testResult.message}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Provider</Label>
              <Input
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                disabled={Boolean(integration)}
                placeholder="SHOPIFY, AMAZON, NOON..."
              />
            </div>
            <div>
              <Label>External Account ID</Label>
              <Input
                value={externalAccountId}
                onChange={(e) => setExternalAccountId(e.target.value)}
                placeholder="Store handle / Seller ID"
              />
            </div>
          </div>

          <div>
            <Label>External Store / Domain (Optional)</Label>
            <Input
              value={externalStoreId}
              onChange={(e) => setExternalStoreId(e.target.value)}
              placeholder="e.g. brand-name.myshopify.com"
            />
          </div>

          {integration && (
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <span className="font-medium">Active Secret Vault:</span>
                  <Badge variant="outline">{integration.keyHint ?? '•••• (Stored)'}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Encrypted at rest (Key Version {integration.encryptionKeyVersion}). Blank credential inputs will preserve current secrets.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => rotateMutation.mutate()}
                disabled={rotateMutation.isPending}
              >
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                Rotate Key
              </Button>
            </div>
          )}

          <div className="space-y-3 pt-2 border-t">
            <h4 className="text-sm font-semibold">Sensitive Credentials (Write-Only)</h4>

            <div>
              <Label>API Key</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={integration?.hasCredentials ? '•••••••• (Leave blank to keep)' : 'Enter API Key'}
              />
            </div>

            <div>
              <Label>API Secret</Label>
              <Input
                type="password"
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
                placeholder={integration?.hasCredentials ? '•••••••• (Leave blank to keep)' : 'Enter API Secret'}
              />
            </div>

            <div>
              <Label>Access Token</Label>
              <Input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={integration?.hasCredentials ? '•••••••• (Leave blank to keep)' : 'Enter Access Token'}
              />
            </div>

            <div>
              <Label>Webhook Signing Secret</Label>
              <Input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={integration?.hasCredentials ? '•••••••• (Leave blank to keep)' : 'Enter HMAC Webhook Secret'}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between">
          <div>
            {integration && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => testMutation.mutate()}
                disabled={testMutation.isPending}
              >
                {testMutation.isPending ? 'Testing...' : 'Test Connection'}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Credentials'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

