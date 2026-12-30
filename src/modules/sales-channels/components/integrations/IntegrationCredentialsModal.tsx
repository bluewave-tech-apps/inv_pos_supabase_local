import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, ShieldCheck, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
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
import { translateChannelEnum } from '../../utils/sales-channels-i18n'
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
  const { t } = useTranslation('sales-channels')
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
      setErrorMessage(err?.message || t('integrations.credentialsModal.errors.saveFailed'))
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
      setTestResult({
        success: true,
        message: t('integrations.credentialsModal.messages.keyRotated'),
      })
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || t('integrations.credentialsModal.errors.rotateFailed'))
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
      setTestResult({
        success: false,
        message: err?.message || t('integrations.credentialsModal.errors.testFailed'),
      })
    },
  })

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            {integration
              ? t('integrations.credentialsModal.titleConfigure', {
                  provider: translateChannelEnum(t, 'providers', integration.provider),
                })
              : t('integrations.credentialsModal.titleAdd')}
          </DialogTitle>
          <DialogDescription>
            {t('integrations.credentialsModal.description')}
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
              <Label>{t('fields.provider')}</Label>
              <Input
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                disabled={Boolean(integration)}
                placeholder={t('integrations.credentialsModal.placeholders.provider')}
              />
            </div>
            <div>
              <Label>{t('fields.externalAccountId')}</Label>
              <Input
                value={externalAccountId}
                onChange={(e) => setExternalAccountId(e.target.value)}
                placeholder={t('integrations.credentialsModal.placeholders.externalAccountId')}
              />
            </div>
          </div>

          <div>
            <Label>{t('integrations.credentialsModal.fields.externalStoreOptional')}</Label>
            <Input
              value={externalStoreId}
              onChange={(e) => setExternalStoreId(e.target.value)}
              placeholder={t('integrations.credentialsModal.placeholders.externalStore')}
            />
          </div>

          {integration && (
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <span className="font-medium">
                    {t('integrations.credentialsModal.vault.activeSecretVault')}
                  </span>
                  <Badge variant="outline">
                    {integration.keyHint ?? t('integrations.credentialsModal.vault.storedMask')}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('integrations.credentialsModal.vault.encryptedNote', {
                    version: integration.encryptionKeyVersion,
                  })}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => rotateMutation.mutate()}
                disabled={rotateMutation.isPending}
              >
                <RefreshCw className="me-1 h-3.5 w-3.5" />
                {t('integrations.credentialsModal.vault.rotateKey')}
              </Button>
            </div>
          )}

          <div className="space-y-3 pt-2 border-t">
            <h4 className="text-sm font-semibold">
              {t('integrations.credentialsModal.sensitiveSectionTitle')}
            </h4>

            <div>
              <Label>{t('integrations.credentialsModal.fields.apiKey')}</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  integration?.hasCredentials
                    ? t('integrations.credentialsModal.placeholders.leaveBlank')
                    : t('integrations.credentialsModal.placeholders.apiKey')
                }
              />
            </div>

            <div>
              <Label>{t('integrations.credentialsModal.fields.apiSecret')}</Label>
              <Input
                type="password"
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
                placeholder={
                  integration?.hasCredentials
                    ? t('integrations.credentialsModal.placeholders.leaveBlank')
                    : t('integrations.credentialsModal.placeholders.apiSecret')
                }
              />
            </div>

            <div>
              <Label>{t('integrations.credentialsModal.fields.accessToken')}</Label>
              <Input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={
                  integration?.hasCredentials
                    ? t('integrations.credentialsModal.placeholders.leaveBlank')
                    : t('integrations.credentialsModal.placeholders.accessToken')
                }
              />
            </div>

            <div>
              <Label>{t('integrations.credentialsModal.fields.webhookSecret')}</Label>
              <Input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={
                  integration?.hasCredentials
                    ? t('integrations.credentialsModal.placeholders.leaveBlank')
                    : t('integrations.credentialsModal.placeholders.webhookSecret')
                }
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
                {testMutation.isPending
                  ? t('integrations.credentialsModal.testing')
                  : t('actions.testConnection')}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('integrations.common.cancel')}
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? t('integrations.credentialsModal.saving')
                : t('integrations.credentialsModal.saveCredentials')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

