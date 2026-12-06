/**
 * Central Warehouse Service Branches Management Route
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Warehouse, ArrowLeft, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import { WarehouseServiceBranches } from "@/modules/warehouse/components/WarehouseServiceBranches";
import { listWarehousesServerFn } from "@/modules/warehouse/api/warehouse.server";
import {
  listWarehouseServicesServerFn,
  requestWarehouseServiceServerFn,
  reviewWarehouseServiceServerFn,
  deactivateWarehouseServiceServerFn,
} from "@/modules/warehouse/api/service-branches.server";
import { listBranchesServerFn } from "@/modules/organization/api/organization.server";
import type {
  WarehouseServiceBranchDTO,
  RequestWarehouseServiceInput,
  ReviewWarehouseServiceInput,
} from "@/modules/warehouse/types/service-branches.types";

export const Route = createFileRoute("/lookups/warehouse/service-branches")({
  component: WarehouseServiceBranchesPage,
});

function WarehouseServiceBranchesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWhId, setSelectedWhId] = useState<string>("");
  const [services, setServices] = useState<WarehouseServiceBranchDTO[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Load warehouses & branches
  useEffect(() => {
    Promise.all([listWarehousesServerFn(), listBranchesServerFn()])
      .then(([whRes, brRes]) => {
        if (Array.isArray(whRes)) {
          setWarehouses(whRes);
          // Default select the first Central Warehouse if any
          const firstCentral = whRes.find((w: any) => w.isCentral);
          if (firstCentral) {
            setSelectedWhId(firstCentral.id.toString());
          } else if (whRes.length > 0) {
            setSelectedWhId(whRes[0].id.toString());
          }
        }
        if (Array.isArray(brRes)) {
          setBranches(
            brRes.map((b: any) => ({
              id: b.id.toString(),
              branchCode: b.branchCode,
              name: b.name,
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  // Load services for selected warehouse
  const loadServices = async (whId: string) => {
    if (!whId) return;
    setIsLoading(true);
    try {
      const data = await listWarehouseServicesServerFn({
        data: { warehouseId: whId },
      });
      setServices(data);
    } catch {
      setServices([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedWhId) {
      loadServices(selectedWhId);
    }
  }, [selectedWhId]);

  const selectedWarehouse = warehouses.find(
    (w) => w.id.toString() === selectedWhId,
  );

  const handleRequest = async (input: RequestWarehouseServiceInput) => {
    await requestWarehouseServiceServerFn({ data: input });
    await loadServices(selectedWhId);
  };

  const handleReview = async (input: ReviewWarehouseServiceInput) => {
    await reviewWarehouseServiceServerFn({ data: input });
    await loadServices(selectedWhId);
  };

  const handleDeactivate = async (serviceId: string) => {
    await deactivateWarehouseServiceServerFn({ data: serviceId });
    await loadServices(selectedWhId);
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/lookups/warehouse/warehouses" })}
          className="text-xs text-zinc-500 mb-2 -ml-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 me-1 rtl:rotate-180" />
          {t(
            "lookups.pages.serviceBranches.backToWarehouses",
            "Back to Warehouses",
          )}
        </Button>

        <LookupPageHeader
          title={t(
            "lookups.pages.serviceBranches.title",
            "Central Warehouse Service Authorizations",
          )}
          description={t(
            "lookups.pages.serviceBranches.description",
            "Govern operating branch permissions to access and route inventory through Central Warehouses.",
          )}
          breadcrumbs={[
            {
              label: t("lookups.navigation.lookups", "Lookups"),
              href: "/lookups",
            },
            {
              label: t("lookups.categories.warehouse", "Warehouse"),
              href: "/lookups",
            },
            {
              label: t("lookups.pages.warehouses.title", "Warehouses"),
              href: "/lookups/warehouse/warehouses",
            },
            {
              label: t(
                "lookups.pages.serviceBranches.breadcrumb",
                "Service Branches",
              ),
            },
          ]}
        />
      </div>

      {/* Warehouse Selector */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Warehouse className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              {t(
                "lookups.pages.serviceBranches.selectFacility",
                "Select Warehouse Facility",
              )}
            </label>
            <p className="text-[11px] text-zinc-500">
              {t(
                "lookups.pages.serviceBranches.selectFacilityDesc",
                "Filter by facility to configure branch service permissions.",
              )}
            </p>
          </div>
        </div>

        <select
          value={selectedWhId}
          onChange={(e) => setSelectedWhId(e.target.value)}
          className="text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 min-w-[280px]"
        >
          {warehouses.map((w) => (
            <option key={w.id.toString()} value={w.id.toString()}>
              {w.warehouseCode} - {w.name}{" "}
              {w.isCentral
                ? t("lookups.pages.serviceBranches.centralTag", "(Central)")
                : t("lookups.pages.serviceBranches.localTag", "(Local)")}
            </option>
          ))}
        </select>
      </div>

      {selectedWarehouse && (
        <WarehouseServiceBranches
          warehouseId={selectedWarehouse.id.toString()}
          warehouseName={selectedWarehouse.name}
          warehouseCode={selectedWarehouse.warehouseCode}
          isCentral={Boolean(selectedWarehouse.isCentral)}
          services={services}
          availableBranches={branches}
          onRequestService={handleRequest}
          onReviewService={handleReview}
          onDeactivateService={handleDeactivate}
          isLoading={isLoading}
        />
      )}
    </div>
  );
}
