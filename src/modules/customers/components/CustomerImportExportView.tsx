import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Download, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  exportCustomersCsvFn,
  importCustomersCsvFn,
} from '../api/customer-advanced.api';
import type { CustomerImportResultDto } from '../types/customer.types';

const SAMPLE_CSV = `customerType,displayName,phone,email,taxNumber
INDIVIDUAL,Nadia Mansour,+201012345678,nadia@example.com,
BUSINESS,Al Noor Trading LLC,+201122334455,billing@alnoor.example,3009911223`;

export function CustomerImportExportView() {
  const { t } = useTranslation('customers');
  const [csvContent, setCsvContent] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importResult, setImportResult] = useState<CustomerImportResultDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const importMutation = useMutation({
    mutationFn: () =>
      importCustomersCsvFn({
        data: { csvContent, skipDuplicates },
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setImportResult(res);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed');
    },
  });

  const exportMutation = useMutation({
    mutationFn: () => exportCustomersCsvFn({ data: {} }),
    onSuccess: (res) => {
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customers-export-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvContent(text);
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/customers">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('importExport.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('importExport.subtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.export">
          <Button
            variant="outline"
            size="sm"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            <Download className="me-1.5 h-4 w-4" />
            {t('actions.exportAll')}
          </Button>
        </PermissionGate>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('importExport.importCard')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="text-sm"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCsvContent(SAMPLE_CSV)}
            >
              {t('importExport.loadTemplate')}
            </Button>
          </div>

          <Textarea
            rows={8}
            className="font-mono text-xs"
            placeholder={SAMPLE_CSV}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
          />

          <div className="flex items-center justify-between rounded-md border p-3">
            <Label>{t('importExport.skipDuplicates')}</Label>
            <Switch checked={skipDuplicates} onCheckedChange={setSkipDuplicates} />
          </div>

          <PermissionGate permission="customers.import">
            <Button
              disabled={!csvContent.trim() || importMutation.isPending}
              onClick={() => importMutation.mutate()}
            >
              <Upload className="me-1.5 h-4 w-4" />
              {t('importExport.runImport')}
            </Button>
          </PermissionGate>
        </CardContent>
      </Card>

      {importResult && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('importExport.results')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">
                {t('importExport.total')}: {importResult.totalRows}
              </Badge>
              <Badge variant="default">
                {t('importExport.created')}: {importResult.createdCount}
              </Badge>
              <Badge variant="secondary">
                {t('importExport.skipped')}: {importResult.skippedCount}
              </Badge>
              <Badge variant="destructive">
                {t('importExport.errors')}: {importResult.errorCount}
              </Badge>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto text-xs">
              {importResult.rows.map((r) => (
                <div
                  key={r.rowNumber}
                  className="flex items-center justify-between rounded border px-3 py-1.5"
                >
                  <span>
                    Row #{r.rowNumber} {r.customerCode ? `(${r.customerCode})` : ''} —{' '}
                    {r.displayName ?? ''}
                  </span>
                  <span className="text-muted-foreground">
                    {r.status}
                    {r.error ? `: ${r.error}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
