/**
 * Store-Warehouse Assignment Approval Inbox Route
 * Feature: 005-store-warehouse-assignment
 */

import { useState, useEffect, useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import { AssignmentApprovalList } from "@/modules/organization/components/AssignmentApprovalList";
import {
  getPendingApprovalsServerFn,
  reviewAssignmentServerFn,
} from "@/modules/organization/api/store-warehouses.server";
import type {
  StoreWarehouseAssignmentDTO,
  ReviewAssignmentInput,
} from "@/modules/organization/types/store-warehouse.types";

export const Route = createFileRoute("/lookups/organization/stores/approvals")({
  component: StoreApprovalsPage,
});

function StoreApprovalsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [pending, setPending] = useState<StoreWarehouseAssignmentDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getPendingApprovalsServerFn();
      setPending(data);
    } catch {
      setPending([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReview = async (input: ReviewAssignmentInput) => {
    await reviewAssignmentServerFn({ data: input });
    await loadData();
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/lookups/organization/stores" })}
          className="text-xs text-zinc-500 mb-2 -ml-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 me-1 rtl:rotate-180" />
          {t("lookups.pages.storeApprovals.backToStores")}
        </Button>

        <LookupPageHeader
          title={t("lookups.pages.storeApprovals.title")}
          description={t("lookups.pages.storeApprovals.description")}
          breadcrumbs={[
            { label: t("lookups.breadcrumbs.lookups"), href: "/lookups" },
            { label: t("lookups.breadcrumbs.organization"), href: "/lookups" },
            {
              label: t("lookups.breadcrumbs.stores"),
              href: "/lookups/organization/stores",
            },
            { label: t("lookups.breadcrumbs.approvals") },
          ]}
        />
      </div>

      <AssignmentApprovalList
        pendingAssignments={pending}
        onReview={handleReview}
        isLoading={isLoading}
      />
    </div>
  );
}
