/**
 * Supplier Contact Add / Edit Dialog
 * Feature: 009-supplier-management (US2: T028)
 * @module modules/suppliers/components/profile/ContactDialog
 */

import { AlertCircle, UserCheck, UserPlus } from 'lucide-react'
import type React from 'react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { SupplierContactDTO } from '../../types/supplier.types'

interface ContactDialogProps {
  isOpen: boolean
  onClose: () => void
  onSave: (payload: {
    id?: string
    name: string
    title?: string | null
    department?: string | null
    email?: string | null
    phone?: string | null
    mobile?: string | null
    isPrimary: boolean
    isActive?: boolean
    notes?: string | null
  }) => Promise<void>
  contact?: SupplierContactDTO | null
  isLoading?: boolean
}

export const ContactDialog: React.FC<ContactDialogProps> = ({
  isOpen,
  onClose,
  onSave,
  contact,
  isLoading = false,
}) => {
  const { t } = useTranslation('suppliers')
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [department, setDepartment] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [mobile, setMobile] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)
  const [isActive, setIsActive] = useState(true)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (contact) {
      setName(contact.name)
      setTitle(contact.title || '')
      setDepartment(contact.department || '')
      setEmail(contact.email || '')
      setPhone(contact.phone || '')
      setMobile(contact.mobile || '')
      setIsPrimary(contact.isPrimary)
      setIsActive(contact.isActive ?? true)
      setNotes(contact.notes || '')
    } else {
      setName('')
      setTitle('')
      setDepartment('')
      setEmail('')
      setPhone('')
      setMobile('')
      setIsPrimary(false)
      setIsActive(true)
      setNotes('')
    }
    setError(null)
  }, [contact, isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError(t('contacts.nameRequiredError'))
      return
    }

    try {
      await onSave({
        id: contact?.id,
        name: name.trim(),
        title: title.trim() || null,
        department: department.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        mobile: mobile.trim() || null,
        isPrimary,
        ...(contact ? { isActive } : {}),
        notes: notes.trim() || null,
      })
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : t('contacts.saveFailedError'))
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {contact ? (
              <UserCheck className="h-5 w-5 text-primary" />
            ) : (
              <UserPlus className="h-5 w-5 text-primary" />
            )}
            <DialogTitle>
              {contact ? t('contacts.editTitle') : t('contacts.createTitle')}
            </DialogTitle>
          </div>
        </DialogHeader>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-xs border border-rose-200 dark:border-rose-900">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('contacts.fullNameLabel')} <span className="text-destructive">*</span>
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('contacts.fullNamePlaceholder')}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('contacts.jobTitleLabel')}
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('contacts.jobTitlePlaceholder')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('contacts.departmentLabel')}
              </label>
              <Input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder={t('contacts.departmentPlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('contacts.emailLabel')}
              </label>
              <Input
                dir="ltr"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('contacts.emailPlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('contacts.phoneLabel')}
              </label>
              <Input
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('contacts.phonePlaceholder')}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('contacts.mobileLabel')}
            </label>
            <Input
              dir="ltr"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder={t('contacts.mobilePlaceholder')}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 p-2 rounded-md bg-muted/40 border">
              <input
                type="checkbox"
                id="isPrimaryContact"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <label
                htmlFor="isPrimaryContact"
                className="text-xs font-medium text-foreground cursor-pointer"
              >
                {t('contacts.setPrimaryCheckbox')}
              </label>
            </div>

            {contact && (
              <div className="flex items-center gap-2 p-2 rounded-md bg-muted/40 border">
                <input
                  type="checkbox"
                  id="isActiveContact"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <label
                  htmlFor="isActiveContact"
                  className="text-xs font-medium text-foreground cursor-pointer"
                >
                  {t('contacts.isActiveCheckbox')}
                </label>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('contacts.notesLabel')}
            </label>
            <textarea
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring min-h-[60px]"
              placeholder={t('contacts.notesPlaceholder')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading || !name.trim()}>
              {isLoading ? t('common.saving') : t('contacts.saveContact')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
