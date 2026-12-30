import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pin, Plus, Trash2, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  addCustomerNoteFn,
  attachCustomerDocumentFn,
  deleteCustomerDocumentFn,
  deleteCustomerNoteFn,
  getCustomerDocumentSignedUrlFn,
  listCustomerDocumentsFn,
  listCustomerNotesFn,
} from '../api/customer-advanced.api';

export function NotesDocsTab({ customerId }: { customerId: string }) {
  const queryClient = useQueryClient();
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const [docType, setDocType] = useState('TAX_CERTIFICATE');
  const [docNumber, setDocNumber] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const { data: notes = [] } = useQuery({
    queryKey: ['customer-notes', customerId],
    queryFn: () => listCustomerNotesFn({ data: { customerId } }),
  });

  const { data: documents = [] } = useQuery({
    queryKey: ['customer-documents', customerId],
    queryFn: () => listCustomerDocumentsFn({ data: { customerId } }),
  });

  const addNoteMut = useMutation({
    mutationFn: () =>
      addCustomerNoteFn({
        data: {
          customerId,
          payload: { title: noteTitle || null, content: noteContent, isPinned },
        },
      }),
    onSuccess: () => {
      setNoteTitle('');
      setNoteContent('');
      setIsPinned(false);
      queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] });
    },
  });

  const delNoteMut = useMutation({
    mutationFn: (noteId: string) => deleteCustomerNoteFn({ data: { customerId, noteId } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] }),
  });

  const uploadDocMut = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Select a file first');
      const arrayBuf = await selectedFile.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Content = btoa(binary);
      return attachCustomerDocumentFn({
        data: {
          customerId,
          payload: {
            documentType: docType,
            documentNumber: docNumber || null,
            fileName: selectedFile.name,
            mimeType: selectedFile.type || 'application/octet-stream',
            fileSizeBytes: selectedFile.size || 1,
            base64Content,
          },
        },
      });
    },
    onSuccess: () => {
      setSelectedFile(null);
      setDocNumber('');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
  });

  const delDocMut = useMutation({
    mutationFn: (documentId: string) =>
      deleteCustomerDocumentFn({ data: { customerId, documentId } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] }),
  });

  const handleDownload = async (documentId: string) => {
    const res = await getCustomerDocumentSignedUrlFn({
      data: { customerId, documentId },
    });
    window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Internal Staff Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <PermissionGate permission="customers.notes.manage">
            <div className="space-y-2 border rounded-md p-3">
              <Input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title (optional)"
              />
              <Textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write internal note..."
                rows={2}
              />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                  />
                  <span>Pin note</span>
                </label>
                <Button
                  size="sm"
                  disabled={!noteContent.trim() || addNoteMut.isPending}
                  onClick={() => addNoteMut.mutate()}
                >
                  <Plus className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Add Note
                </Button>
              </div>
            </div>
          </PermissionGate>

          <div className="space-y-2">
            {notes.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notes yet.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="rounded-md border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="font-medium flex items-center gap-1.5">
                      {n.isPinned && <Pin className="h-3 w-3 text-primary" />}
                      <span>{n.title || 'Note'}</span>
                    </div>
                    <PermissionGate permission="customers.notes.manage">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        aria-label={`Delete note ${n.title || 'Note'}`}
                        onClick={() => delNoteMut.mutate(n.id)}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </Button>
                    </PermissionGate>
                  </div>
                  <p className="text-muted-foreground whitespace-pre-wrap">{n.content}</p>
                  <div className="text-[11px] text-muted-foreground">
                    {n.createdByEmployeeName || 'Staff'} ·{' '}
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Private Documents */}
      <PermissionGate permission="customers.documents.view">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Private Documents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <PermissionGate permission="customers.documents.manage">
              <div className="space-y-2 border rounded-md p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Document Type</Label>
                    <Input
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                      placeholder="TAX_CERTIFICATE, CR, ID..."
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Document Number</Label>
                    <Input
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="Optional ref #"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                  <Button
                    size="sm"
                    disabled={!selectedFile || uploadDocMut.isPending}
                    onClick={() => uploadDocMut.mutate()}
                  >
                    <Upload className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Upload
                  </Button>
                </div>
              </div>
            </PermissionGate>

            <div className="space-y-2">
              {documents.length === 0 ? (
                <p className="text-xs text-muted-foreground">No private documents attached.</p>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-md border p-3 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary shrink-0" />
                      <div>
                        <div className="font-medium">{doc.fileName}</div>
                        <div className="text-muted-foreground">
                          <Badge variant="outline" className="me-1 text-[10px]">
                            {doc.documentType}
                          </Badge>
                          {(doc.fileSizeBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => handleDownload(doc.id)}
                      >
                        <Download className="h-3 w-3 me-1" aria-hidden="true" /> Signed URL
                      </Button>
                      <PermissionGate permission="customers.documents.manage">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          aria-label={`Delete document ${doc.fileName}`}
                          onClick={() => delDocMut.mutate(doc.id)}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </Button>
                      </PermissionGate>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </PermissionGate>
    </div>
  );
}
