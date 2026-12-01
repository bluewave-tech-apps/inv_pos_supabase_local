/**
 * Compliance Documents & Digital Attachments List Component
 * Feature: 006-inventory-items-tracking (US7 / T062)
 */

import React, { useState } from 'react'
import { toast } from 'sonner'
import {
  FileText,
  Plus,
  Download,
  Trash2,
  AlertTriangle,
  FileCheck,
  ShieldAlert,
  Loader2,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
  const [mimeType] = useState('application/pdf')
  const [expirationDate, setExpirationDate] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  // Delete AlertDialog state (replaces prompt())
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null)
  const [deleteReason, setDeleteReason] = useState('')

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

      toast.success(`Attached compliance document "${title.trim()}".`)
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
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate download URL')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteMutation.mutateAsync({
        documentId: deleteTarget.id,
        changeReason: deleteReason.trim() || undefined,
      })
      toast.success(`Removed document "${deleteTarget.title}".`)
      setDeleteTarget(null)
      setDeleteReason('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete document')
    }
  }

  const getCategoryBadge = (cat: DocumentCategory) => {
    switch (cat) {
      case 'MSDS':
        return <Badge variant="warning">MSDS / Hazmat</Badge>
      case 'COMPLIANCE_CERTIFICATE':
        return <Badge variant="success">Certificate</Badge>
      case 'QUALITY_REPORT':
        return <Badge variant="info">Quality / QA</Badge>
      case 'USER_MANUAL':
        return <Badge className="bg-purple-600 text-white">User Manual</Badge>
      default:
        return <Badge variant="outline">{cat}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {/* Attach Document Card */}
      {canManageDocuments && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileCheck className="h-4 w-4 text-primary" />
                  Compliance &amp; Regulatory Document Attachments
                </CardTitle>
                <CardDescription>
                  Attach MSDS sheets, ISO certificates, and lab quality test reports to this
                  inventory item.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant={showAttachForm ? 'outline' : 'default'}
                onClick={() => setShowAttachForm(!showAttachForm)}
                className="w-full sm:w-auto"
              >
                {showAttachForm ? (
                  'Cancel'
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-1" /> Attach Document
                  </>
                )}
              </Button>
            </div>
          </CardHeader>
          {showAttachForm && (
            <CardContent>
              <form onSubmit={handleAttach} className="space-y-4 border-t border-border pt-4">
                {formError && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>{formError}</AlertDescription>
                  </Alert>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Document Category *</Label>
                    <Select
                      value={category}
                      onValueChange={(val) => setCategory(val as DocumentCategory)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MSDS">MSDS (Material Safety Data Sheet)</SelectItem>
                        <SelectItem value="COMPLIANCE_CERTIFICATE">
                          Compliance Certificate
                        </SelectItem>
                        <SelectItem value="QUALITY_REPORT">Quality / COA Report</SelectItem>
                        <SelectItem value="USER_MANUAL">User Manual / Technical Spec</SelectItem>
                        <SelectItem value="OTHER">Other Compliance Document</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-medium">Document Title *</Label>
                    <Input
                      required
                      placeholder="e.g. 2026 OSHA Hazmat Safety Datasheet"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Original File Name *</Label>
                    <Input
                      required
                      placeholder="e.g. msds-rev4.pdf"
                      value={fileName}
                      onChange={(e) => setFileName(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">File Size (Bytes) *</Label>
                    <Input
                      required
                      type="number"
                      min="1"
                      placeholder="e.g. 250000"
                      value={fileSizeBytes}
                      onChange={(e) => setFileSizeBytes(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Expiration Date (Optional)</Label>
                    <DatePicker
                      value={expirationDate}
                      onChange={setExpirationDate}
                      allowClear
                      className="h-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Storage Key / Path (Optional)</Label>
                  <Input
                    placeholder="Leave empty for auto-generated UUID path in 'inventory-documents' bucket"
                    value={filePath}
                    onChange={(e) => setFilePath(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={attachMutation.isPending}
                    className="w-full sm:w-auto"
                  >
                    {attachMutation.isPending && (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    )}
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
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 text-xs text-muted-foreground">Loading documents...</div>
          ) : documents.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No compliance documents attached to this inventory item.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Document Title</TableHead>
                  <TableHead>File Name / Size</TableHead>
                  <TableHead>Expiration</TableHead>
                  <TableHead>Uploaded By</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell>{getCategoryBadge(doc.documentCategory)}</TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground text-xs">{doc.title}</div>
                      <div className="text-[11px] font-mono text-muted-foreground truncate max-w-xs">
                        {doc.filePath}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{doc.fileName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatBytes(doc.fileSizeBytes)} &bull; {doc.mimeType}
                      </div>
                    </TableCell>
                    <TableCell>
                      {doc.expirationDate ? (
                        doc.isExpired ? (
                          <Badge variant="destructive" className="inline-flex items-center gap-1">
                            <ShieldAlert className="h-3 w-3" /> Expired ({doc.expirationDate})
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Expires {doc.expirationDate}
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground">Permanent / No Expiry</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {doc.uploadedByEmployeeName ?? 'System'}
                    </TableCell>
                    <TableCell className="text-right space-x-1 whitespace-nowrap">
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
                          onClick={() => {
                            setDeleteReason('')
                            setDeleteTarget({ id: doc.id, title: doc.title })
                          }}
                          disabled={deleteMutation.isPending}
                          className="text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              Remove Compliance Document?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes{' '}
              <strong className="text-foreground">&ldquo;{deleteTarget?.title}&rdquo;</strong> from
              this inventory item&apos;s compliance attachments.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-1">
            <Label htmlFor="doc-delete-reason" className="text-xs font-medium">
              Removal Reason (Optional)
            </Label>
            <Textarea
              id="doc-delete-reason"
              rows={2}
              placeholder="e.g. Superseded by revised 2026 datasheet"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              disabled={deleteMutation.isPending}
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmDelete()
              }}
              disabled={deleteMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {deleteMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              )}
              Remove Document
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
