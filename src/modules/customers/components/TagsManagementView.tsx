import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  createCustomerTagFn,
  listCustomerTagsFn,
  updateCustomerTagFn,
} from '../api/customer-groups-tags.api';

export function TagsManagementView() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tagCode, setTagCode] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563eb');

  const { data: tags = [], isLoading } = useQuery({
    queryKey: ['customer-tags', 'list'],
    queryFn: () => listCustomerTagsFn({ data: {} }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createCustomerTagFn({
        data: {
          tagCode: tagCode.trim().toUpperCase(),
          name: name.trim(),
          color,
          isActive: true,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-tags'] });
      setDialogOpen(false);
      setTagCode('');
      setName('');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ tagId, isActive }: { tagId: string; isActive: boolean }) =>
      updateCustomerTagFn({ data: { tagId, payload: { isActive } } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-tags'] });
    },
  });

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
            <h1 className="text-2xl font-bold tracking-tight">{t('tags.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('tags.subtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.tags.manage">
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="me-1.5 h-4 w-4" />
            {t('tags.create')}
          </Button>
        </PermissionGate>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('tags.listTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.name')}</TableHead>
                <TableHead>{t('tags.color')}</TableHead>
                <TableHead>{t('tags.customersCount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    {t('common.loading')}
                  </TableCell>
                </TableRow>
              ) : tags.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    {t('tags.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                tags.map((tag) => (
                  <TableRow key={tag.id}>
                    <TableCell className="font-mono text-xs">{tag.tagCode}</TableCell>
                    <TableCell className="font-medium">{tag.name}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        style={
                          tag.color
                            ? { borderColor: tag.color, color: tag.color }
                            : undefined
                        }
                      >
                        {tag.color ?? '#2563eb'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {tag.customerCount ?? 0}
                    </TableCell>
                    <TableCell>
                      <PermissionGate
                        permission="customers.tags.manage"
                        fallback={
                          <Badge variant={tag.isActive ? 'default' : 'secondary'}>
                            {tag.isActive ? t('common.active') : t('common.inactive')}
                          </Badge>
                        }
                      >
                        <Switch
                          checked={tag.isActive}
                          onCheckedChange={(checked) =>
                            toggleMutation.mutate({ tagId: tag.id, isActive: checked })
                          }
                        />
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('tags.create')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('fields.code')} *</Label>
                <Input
                  value={tagCode}
                  onChange={(e) => setTagCode(e.target.value)}
                  placeholder="RAMADAN_VIP"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('fields.name')} *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ramadan VIP"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('tags.color')}</Label>
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button
              disabled={!tagCode.trim() || !name.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {t('actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
