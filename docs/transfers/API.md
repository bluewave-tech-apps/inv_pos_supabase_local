# Inventory Balance Transfer Module — Server Functions & API Reference

**Feature**: `011-inventory-transfers`  
**Protocol**: TanStack Start Server Functions (`createServerFn`) + REST-ready Service Layer  
**Validation**: Zod Schemas (`zod`)  
**Error Protocol**: Zero-Silent-Failure; HTTP 400/403/409 with descriptive ERP error messages.

---

## 1. Transfer Requests & Approvals API

### `createTransferRequestServerFn`
- **Method**: `POST`
- **Payload**: `CreateTransferRequestInput`
- **Description**: Creates a new inter-warehouse transfer in `DRAFT` (or immediately submits to `PENDING_APPROVAL`). Evaluates origin available stock and unit costs.

### `submitTransferRequestServerFn`
- **Method**: `POST`
- **Payload**: `{ transferId, companyId, actorEmployeeId }`
- **Description**: Submits a `DRAFT` transfer for multi-tier approval evaluation.

### `approveTransferRequestServerFn`
- **Method**: `POST`
- **Payload**: `ApproveTransferRequestInput`
- **Description**: Evaluates approval policy tiers, checks Separation of Duties, and atomically places a pessimistic reservation on origin warehouse stock (`StockReservationsService`).

### `rejectTransferRequestServerFn`
- **Method**: `POST`
- **Payload**: `RejectTransferRequestInput`
- **Description**: Rejects a transfer with mandatory reason; creates zero stock reservations.

### `cancelTransferRequestServerFn`
- **Method**: `POST`
- **Payload**: `CancelTransferRequestInput`
- **Description**: Cancels an approved transfer prior to dispatch and immediately releases all origin reservations.

### `closeRemainingTransferBalanceFn`
- **Method**: `POST`
- **Payload**: `CloseRemainingBalanceInput`
- **Description**: Closes unfulfilled transfer balances following partial shipments and releases unused reservations.

---

## 2. Warehouse Picking API

### `createPickingSlipFn`
- **Method**: `POST`
- **Payload**: `CreatePickingSlipInput`
- **Description**: Generates an actionable warehouse picking slip from an approved transfer.

### `scanPickingItemFn`
- **Method**: `POST`
- **Payload**: `ScanPickingItemInput`
- **Description**: Validates scanned barcode, verifies batch expiry date (rejects expired lots), checks serial uniqueness, and records picked quantities.

### `completePickingSlipFn`
- **Method**: `POST`
- **Payload**: `CompletePickingSlipInput`
- **Description**: Finalizes the picking session and transitions transfer to `PICKED`.

---

## 3. Dispatch & Transit Custody API

### `postTransferDispatchFn`
- **Method**: `POST`
- **Payload**: `PostTransferDispatchInput`
- **Description**: Atomically posts `TRANSFER_DISPATCH` via `StockPostingEngine`:
  - `OUT` from Origin Warehouse `AVAILABLE`
  - `IN` to `WH-TRANSIT-VIRTUAL` `IN_TRANSIT`
  - Releases proportional origin stock reservation.
  - Enforces `idempotencyKey`.

### `listDispatchesByTransferFn`
- **Method**: `GET`
- **Params**: `{ companyId, transferId }`
- **Description**: Lists outbound shipments, carrier manifests, and plate numbers.

---

## 4. Destination Receiving & Quarantine API

### `postTransferReceiptFn`
- **Method**: `POST`
- **Payload**: `PostTransferReceiptInput`
- **Description**: Atomically posts `TRANSFER_RECEIPT` via `StockPostingEngine`:
  - `OUT` from `WH-TRANSIT-VIRTUAL` `IN_TRANSIT`
  - `IN` good quantity to Destination Warehouse `AVAILABLE`
  - `IN` damaged quantity to Destination Warehouse `QUARANTINE` (`DAMAGED` status)
  - Missing shortage quantity remains inside `WH-TRANSIT-VIRTUAL` and auto-opens `SHORTAGE` exception.

### `listReceiptsByTransferFn`
- **Method**: `GET`
- **Params**: `{ companyId, transferId }`
- **Description**: Lists completed receiving intake inspections.

---

## 5. Exceptions, Investigations & Reconciliation API

### `assignTransferInvestigatorFn`
- **Method**: `POST`
- **Payload**: `AssignInvestigatorInput`
- **Description**: Assigns a qualified investigator to a shortage or damage case.

### `submitTransferInvestigationFindingsFn`
- **Method**: `POST`
- **Payload**: `SubmitInvestigationFindingsInput`
- **Description**: Submits investigation root cause, photographic/documentary evidence, and proposed resolution.

### `resolveTransferExceptionFn`
- **Method**: `POST`
- **Payload**: `ResolveExceptionInput`
- **Description**: Independent controller approves resolution (enforcing Separation of Duties) and posts compensating `StockPostingEngine` transaction (`STOCK_ADJUSTMENT` or `TRANSFER_RECEIPT`) to reconcile `WH-TRANSIT-VIRTUAL` custody.

---

## 6. Analytics, Aging & Governance Settings API

### `getTransferDashboardKpisFn`
- **Method**: `GET`
- **Params**: `{ companyId, canViewCost }`
- **Description**: Returns live KPI cards including active in-transit counts, overdue SLA counts, and transit valuations.

### `getInTransitAgingReportFn`
- **Method**: `GET`
- **Params**: `{ companyId, canViewCost, onlyOverdue }`
- **Description**: Identifies in-transit shipments exceeding the company SLA threshold (e.g. 48 hours).

### `getTransferSettingsFn` & `updateTransferSettingsFn`
- **Method**: `GET` / `POST`
- **Description**: Manages singleton `WH-TRANSIT-VIRTUAL` warehouse bindings, partial fulfillment toggles, over-receipt policies, and damage photo mandates.

