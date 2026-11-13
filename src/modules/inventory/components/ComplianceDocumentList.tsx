/**
 * Compliance Documents & Digital Attachments List Component
 * Feature: 006-inventory-items-tracking (US7 / T062)
 */

import React, { useState } from 'react'
import {
  FileText,
  Plus,
  Download,
  Trash2,
  AlertTriangle,
  FileCheck,
  ShieldAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  useItemDocumentsQuery,
  useAttachDocumentMutation,
  useDeleteDocumentMutation,
  useGetDocumentDownloadUrlMutation,
} from '../queries/useInventoryDocuments'
import type { DocumentCategory } from '../schemas/inventory-documents.schema'

interface ComplianceDocumentListProps {
  inventoryItemId: string
  canManageDocuments?: boolean
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

export function ComplianceDocumentList({
  inventoryItemId,
  canManageDocuments = true,
}: ComplianceDocumentListProps) {
  const { data: documents = [], isLoading } = useItemDocumentsQuery(inventoryItemId)
  const attachMutation = useAttachDocumentMutation(inventoryItemId)
  const deleteMutation = useDeleteDocumentMutation(inventoryItemId)
  const downloadMutation = useGetDocumentDownloadUrlMutation()

  // Form State
  const [showAttachForm, setShowAttachForm] = useState(false)
  const [category, setCategory] = useState<DocumentCategory>('MSDS')
  const [title, setTitle] = useState('')
  const [fileName, setFileName] = useState('')
  const [filePath, setFilePath] = useState('')
  const [fileSizeBytes, setFileSizeBytes] = useState<string>('')
  const [mimeType, setMimeType] = useState('application/pdf')
  const [expirationDate, setExpirationDate] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const handleAttach = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const size = Number(fileSizeBytes)
    if (!size || size <= 0) {
      setFormError('File size must be greater than 0 bytes')
      return
    }

    try {
      await attachMutation.mutateAsync({
        inventoryItemId,
        documentCategory: category,
        title: title.trim(),
        fileName: fileName.trim(),
        filePath: filePath.trim() || `${inventoryItemId}/${Date.now()}_${fileName.trim()}`,
        fileSizeBytes: size,
        mimeType: mimeType.trim() || 'application/pdf',
        expirationDate: expirationDate || null,
      })

      setShowAttachForm(false)
      setTitle('')
      setFileName('')
      setFilePath('')
      setFileSizeBytes('')
      setExpirationDate('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to attach document')
    }
  }

  const handleDownload = async (documentId: string) => {
    try {
      const res = await downloadMutation.mutateAsync({ documentId })
      window.open(res.downloadUrl, '_blank')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to generate download URL')
    }
  }

  const handleDelete = async (documentId: string, docTitle: string) => {
    const reason = prompt(`Reason for removing document '${docTitle}':`)
    if (reason === null) return

    try {
      await deleteMutation.mutateAsync({
        documentId,
        changeReason: reason || undefined,
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete document')
    }
  }

  const getCategoryBadge = (cat: DocumentCategory) => {
    switch (cat) {
      case 'MSDS':
        return <Badge className="bg-amber-600 text-white">MSDS / Hazmat</Badge>
      case 'COMPLIANCE_CERTIFICATE':
        return <Badge className="bg-emerald-600 text-white">Certificate</Badge>
      case 'QUALITY_REPORT':
        return <Badge className="bg-blue-600 text-white">Quality / QA</Badge>
      case 'USER_MANUAL':
        return <Badge className="bg-purple-600 text-white">User Manual</Badge>
      default:
        return <Badge variant="outline">{cat}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {/* Attach Document Dialog/Card */}
      {canManageDocuments && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileCheck className="h-4 w-4 text-primary" />
                  Compliance &amp; Regulatory Document Attachments
                </CardTitle>
                <CardDescription>
                  Attach MSDS sheets, ISO certificates, and lab quality test reports to this inventory item.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant={showAttachForm ? 'outline' : 'default'}
                onClick={() => setShowAttachForm(!showAttachForm)}
              >
                {showAttachForm ? 'Cancel' : <><Plus className="h-4 w-4 mr-1" /> Attach Document</>}
              </Button>
            </div>
          </CardHeader>
          {showAttachForm && (
            <CardContent>
              <form onSubmit={handleAttach} className="space-y-4 border-t pt-4">
                {formError && (
                  <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Document Category *</Label>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                    >
                      <option value="MSDS">MSDS (Material Safety Data Sheet)</option>
                      <option value="COMPLIANCE_CERTIFICATE">Compliance Certificate</option>
                      <option value="QUALITY_REPORT">Quality / COA Report</option>
                      <option value="USER_MANUAL">User Manual / Technical Spec</option>
                      <option value="OTHER">Other Compliance Document</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label>Document Title *</Label>
                    <Input
                      required
                      placeholder="e.g. 2026 OSHA Hazmat Safety Datasheet"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Original File Name *</Label>
                    <Input
                      required
                      placeholder="e.g. msds-rev4.pdf"
                      value={fileName}
                      onChange={(e) => setFileName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>File Size (Bytes) *</Label>
                    <Input
                      required
                      type="number"
                      min="1"
                      placeholder="e.g. 250000"
                      value={fileSizeBytes}
                      onChange={(e) => setFileSizeBytes(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Expiration Date (Optional)</Label>
                    <DatePicker
                      value={expirationDate}
                      onChange={setExpirationDate}
                      allowClear
                      className="h-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Storage Key / Path (Optional)</Label>
                  <Input
                    placeholder="Leave empty for auto-generated UUID path in 'inventory-documents' bucket"
                    value={filePath}
                    onChange={(e) => setFilePath(e.target.value)}
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={attachMutation.isPending}>
                    {attachMutation.isPending ? 'Saving...' : 'Attach Compliance Document'}
                  </Button>
                </div>
              </form>
            </CardContent>
          )}
        </Card>
      )}

      {/* Documents List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Attached Compliance Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading documents...</div>
          ) : documents.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground border rounded-md">
              No compliance documents attached to this inventory item.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 pr-4">Document Title</th>
                    <th className="py-2 pr-4">File Name / Size</th>
                    <th className="py-2 pr-4">Expiration</th>
                    <th className="py-2 pr-4">Uploaded By</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td className="py-2.5 pr-4">{getCategoryBadge(doc.documentCategory)}</td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-foreground">{doc.title}</div>
                        <div className="text-xs font-mono text-muted-foreground truncate max-w-xs">
                          {doc.filePath}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div>{doc.fileName}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatBytes(doc.fileSizeBytes)} &bull; {doc.mimeType}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        {doc.expirationDate ? (
                          <div className="flex items-center gap-1.5">
                            {doc.isExpired ? (
                              <Badge variant="destructive" className="flex items-center gap-1">
                                <ShieldAlert className="h-3 w-3" /> Expired ({doc.expirationDate})
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Expires {doc.expirationDate}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Permanent / No Expiry</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {doc.uploadedByEmployeeName ?? 'System'}
                      </td>
                      <td className="py-2.5 text-right space-x-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownload(doc.id)}
                          disabled={downloadMutation.isPending}
                        >
                          <Download className="h-3.5 w-3.5 mr-1" />
                          Download
                        </Button>
                        {canManageDocuments && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(doc.id, doc.title)}
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

