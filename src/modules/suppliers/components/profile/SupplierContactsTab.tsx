/**
 * Supplier Contacts Tab Component
 * Feature: 009-supplier-management (US2: T028)
 * @module modules/suppliers/components/profile/SupplierContactsTab
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Plus, Edit2, Trash2, Star, Mail, Phone, Smartphone, Users } from 'lucide-react';
import {
  listSupplierContactsServerFn,
  createSupplierContactServerFn,
  updateSupplierContactServerFn,
  deleteSupplierContactServerFn,
} from '../../api/supplier-contacts.api';
import { ContactDialog } from './ContactDialog';
import type { SupplierContactDTO } from '../../types/supplier.types';

interface SupplierContactsTabProps {
  supplierId: string;
}

export const SupplierContactsTab: React.FC<SupplierContactsTabProps> = ({ supplierId }) => {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<SupplierContactDTO | null>(null);

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['supplier-contacts', supplierId],
    queryFn: () => listSupplierContactsServerFn({ data: supplierId }),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (payload.id) {
        return await updateSupplierContactServerFn({ data: payload });
      }
      return await createSupplierContactServerFn({
        data: {
          ...payload,
          supplierId,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-contacts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      setIsDialogOpen(false);
      setSelectedContact(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierContactServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-contacts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
    },
  });

  const makePrimaryMutation = useMutation({
    mutationFn: (id: string) => updateSupplierContactServerFn({ data: { id, isPrimary: true } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-contacts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
    },
  });

  const handleEdit = (contact: SupplierContactDTO) => {
    setSelectedContact(contact);
    setIsDialogOpen(true);
  };

  const handleCreate = () => {
    setSelectedContact(null);
    setIsDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Commercial Contact Representatives
          </h3>
          <p className="text-xs text-muted-foreground">
            Maintain sales directors, accounts managers, and logistics coordinators with exactly one primary representative.
          </p>
        </div>
        <Button size="sm" onClick={handleCreate}>
          <Plus className="h-4 w-4 mr-1.5" />
          Add Contact
        </Button>
      </div>

      <div className="rounded-lg border bg-card shadow-xs overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="text-xs font-semibold">Contact Person</TableHead>
              <TableHead className="text-xs font-semibold">Department</TableHead>
              <TableHead className="text-xs font-semibold">Direct Email</TableHead>
              <TableHead className="text-xs font-semibold">Phone / Mobile</TableHead>
              <TableHead className="text-xs font-semibold">Status</TableHead>
              <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-xs text-muted-foreground">
                  Loading contacts...
                </TableCell>
              </TableRow>
            ) : contacts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-xs text-muted-foreground">
                  No commercial contacts registered yet. Click &quot;Add Contact&quot; to add a representative.
                </TableCell>
              </TableRow>
            ) : (
              contacts.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div>
                        <div className="font-medium text-xs text-foreground flex items-center gap-1.5">
                          {c.name}
                          {c.isPrimary && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                              <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                              Primary
                            </span>
                          )}
                        </div>
                        {c.title && <div className="text-[11px] text-muted-foreground">{c.title}</div>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {c.department || '—'}
                  </TableCell>
                  <TableCell className="text-xs">
                    {c.email ? (
                      <a
                        href={`mailto:${c.email}`}
                        className="text-primary hover:underline flex items-center gap-1"
                      >
                        <Mail className="h-3 w-3 text-muted-foreground" />
                        {c.email}
                      </a>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="space-y-0.5">
                      {c.phone && (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          {c.phone}
                        </div>
                      )}
                      {c.mobile && (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Smartphone className="h-3 w-3" />
                          {c.mobile}
                        </div>
                      )}
                      {!c.phone && !c.mobile && '—'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                      Active
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {!c.isPrimary && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs text-muted-foreground hover:text-amber-700"
                          title="Set as Primary"
                          onClick={() => makePrimaryMutation.mutate(c.id)}
                          disabled={makePrimaryMutation.isPending}
                        >
                          <Star className="h-3.5 w-3.5 mr-1" />
                          Set Primary
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        onClick={() => handleEdit(c)}
                        title="Edit Contact"
                      >
                        <Edit2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                        onClick={() => {
                          if (confirm(`Remove contact ${c.name}?`)) {
                            deleteMutation.mutate(c.id);
                          }
                        }}
                        disabled={deleteMutation.isPending}
                        title="Delete Contact"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {isDialogOpen && (
        <ContactDialog
          isOpen={isDialogOpen}
          onClose={() => {
            setIsDialogOpen(false);
            setSelectedContact(null);
          }}
          onSave={async (payload) => {
            await saveMutation.mutateAsync(payload);
          }}
          contact={selectedContact}
          isLoading={saveMutation.isPending}
        />
      )}
    </div>
  );
};

