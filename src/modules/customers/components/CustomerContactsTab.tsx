import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Star, UserCheck, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  addCustomerContactFn,
  listCustomerContactsFn,
  updateCustomerContactFn,
} from '../api/customer-addresses-contacts.api';

export function CustomerContactsTab({ customerId }: { customerId: string }) {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [contactName, setContactName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['customer-contacts', customerId],
    queryFn: () => listCustomerContactsFn({ data: { customerId } }),
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['customer-contacts', customerId] });

  const addMutation = useMutation({
    mutationFn: () =>
      addCustomerContactFn({
        data: {
          customerId,
          payload: {
            contactName,
            jobTitle: jobTitle || null,
            phone: phone || null,
            email: email || null,
            isPrimary,
            isActive: true,
          },
        },
      }),
    onSuccess: () => {
      setContactName('');
      setJobTitle('');
      setPhone('');
      setEmail('');
      setIsPrimary(false);
      setShowAdd(false);
      refresh();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ contactId, payload }: { contactId: string; payload: any }) =>
      updateCustomerContactFn({ data: { customerId, contactId, payload } }),
    onSuccess: refresh,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Business Contacts</h3>
        <PermissionGate permission="customers.contacts.manage">
          <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="h-4 w-4 me-1" aria-hidden="true" />
            {showAdd ? 'Close' : 'Add Contact'}
          </Button>
        </PermissionGate>
      </div>

      {showAdd && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label>Contact Name *</Label>
                <Input value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Job Title</Label>
                <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrimary}
                  onChange={(e) => setIsPrimary(e.target.checked)}
                />
                <span>Set as Primary Contact</span>
              </label>
              <Button
                size="sm"
                disabled={!contactName.trim() || addMutation.isPending}
                onClick={() => addMutation.mutate()}
              >
                Save Contact
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading contacts...</p>
      ) : contacts.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No contacts added yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {contacts.map((c) => (
            <Card key={c.id}>
              <CardContent className="p-4 flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-primary" />
                    <span className="font-medium text-sm">{c.contactName}</span>
                    {c.isPrimary && <Badge>Primary</Badge>}
                  </div>
                  {c.jobTitle && <div className="text-xs text-muted-foreground">{c.jobTitle}</div>}
                  <div className="text-xs text-muted-foreground">
                    {c.phone || '—'} · {c.email || '—'}
                  </div>
                </div>
                <PermissionGate permission="customers.contacts.manage">
                  <div className="flex gap-1">
                    {!c.isPrimary && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          updateMutation.mutate({
                            contactId: c.id,
                            payload: { isPrimary: true },
                          })
                        }
                      >
                        <Star className="h-3 w-3 me-1" aria-hidden="true" /> Primary
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive"
                      aria-label={`Deactivate ${c.contactName}`}
                      title={`Deactivate ${c.contactName}`}
                      onClick={() =>
                        updateMutation.mutate({
                          contactId: c.id,
                          payload: { isActive: false, isPrimary: false },
                        })
                      }
                    >
                      <UserX className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </div>
                </PermissionGate>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
