/**
 * Supplier Contacts Tab Component
 * Feature: 009-supplier-management (US2: T028)
 * @module modules/suppliers/components/profile/SupplierContactsTab
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Edit2, Trash2, Star, Mail, Phone, Smartphone, Users } from 'lucide-react';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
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
  const { t } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const { hasPermission } = useAuthorization();
  const canManage =
    hasPermission('suppliers.contact.manage') || hasPermission('suppliers.supplier.manage');

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<SupplierContactDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SupplierContactDTO | null>(null);

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['supplier-contacts', supplierId],
    queryFn: () => listSupplierContactsServerFn({ data: supplierId }),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: string;
      name: string;
      title?: string | null;
      department?: string | null;
      email?: string | null;
      phone?: string | null;
      mobile?: string | null;
      isPrimary: boolean;
      isActive?: boolean;
      notes?: string | null;
    }) => {
      if (payload.id) {
        return await updateSupplierContactServerFn({
          data: {
            id: payload.id,
            name: payload.name,
            title: payload.title,
            department: payload.department,
            email: payload.email,
            phone: payload.phone,
            mobile: payload.mobile,
            isPrimary: payload.isPrimary,
            isActive: payload.isActive,
            notes: payload.notes,
          },
        });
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
      toast.success(t('contacts.savedToast'));
      setIsDialogOpen(false);
      setSelectedContact(null);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error && err.message ? err.message : t('contacts.saveFailedError'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierContactServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-contacts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('contacts.deletedToast'));
      setDeleteTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error && err.message ? err.message : t('contacts.saveFailedError'));
    },
  });

  const makePrimaryMutation = useMutation({
    mutationFn: (id: string) => updateSupplierContactServerFn({ data: { id, isPrimary: true } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-contacts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('contacts.primaryUpdatedToast'));
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error && err.message ? err.message : t('contacts.saveFailedError'));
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
            {t('contacts.title')}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t('contacts.subtitle')}
          </p>
        </div>
        {canManage && (
          <Button size="sm" onClick={handleCreate}>
            <Plus className="h-4 w-4 me-1.5" />
            {t('contacts.addContact')}
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card shadow-xs overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="text-xs font-semibold">{t('contacts.colPerson')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('contacts.colDepartment')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('contacts.colEmail')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('contacts.colPhone')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('contacts.colStatus')}</TableHead>
              <TableHead className="text-end text-xs font-semibold">{t('contacts.colActions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-xs text-muted-foreground">
                  {t('contacts.loading')}
                </TableCell>
              </TableRow>
            ) : contacts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-xs text-muted-foreground">
                  {t('contacts.empty')}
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
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                              <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                              {t('common.primary')}
                            </span>
                          )}
                        </div>
                        {c.title && <div className="text-[11px] text-muted-foreground">{c.title}</div>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {c.department || t('common.none')}
                  </TableCell>
                  <TableCell className="text-xs">
                    {c.email ? (
                      <a
                        href={`mailto:${c.email}`}
                        className="text-primary hover:underline flex items-center gap-1"
                        dir="ltr"
                      >
                        <Mail className="h-3 w-3 text-muted-foreground" />
                        {c.email}
                      </a>
                    ) : (
                      t('common.none')
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="space-y-0.5">
                      {c.phone && (
                        <div className="flex items-center gap-1 text-muted-foreground" dir="ltr">
                          <Phone className="h-3 w-3" />
                          {c.phone}
                        </div>
                      )}
                      {c.mobile && (
                        <div className="flex items-center gap-1 text-muted-foreground" dir="ltr">
                          <Smartphone className="h-3 w-3" />
                          {c.mobile}
                        </div>
                      )}
                      {!c.phone && !c.mobile && t('common.none')}
                    </div>
                  </TableCell>
                  <TableCell>
                    {c.isActive ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium">
                        {t('common.active')}
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 font-medium">
                        {t('common.inactive')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    {canManage && (
                      <div className="flex items-center justify-end gap-1">
                        {!c.isPrimary && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs text-muted-foreground hover:text-amber-700"
                            title={t('contacts.setPrimary')}
                            onClick={() => makePrimaryMutation.mutate(c.id)}
                            disabled={makePrimaryMutation.isPending}
                          >
                            <Star className="h-3.5 w-3.5 me-1" />
                            {t('contacts.setPrimary')}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0"
                          onClick={() => handleEdit(c)}
                          title={t('contacts.editContact')}
                        >
                          <Edit2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                          onClick={() => setDeleteTarget(c)}
                          disabled={deleteMutation.isPending}
                          title={t('contacts.deleteContact')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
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

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('contacts.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? t('contacts.deleteDesc', { name: deleteTarget.name })
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? t('common.processing') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

