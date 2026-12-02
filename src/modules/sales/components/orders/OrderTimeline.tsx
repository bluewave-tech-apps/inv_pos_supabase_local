/**
 * Order Lifecycle Timeline Component
 * Feature: 016-sales-management (T026)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { CheckCircle2, Clock, FileText, Package, ShieldCheck, XCircle, Receipt } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface OrderTimelineProps {
  order: {
    orderNumber: string;
    status: string;
    approvalStatus?: string;
    fulfillmentStatus?: string;
    paymentStatus?: string;
    createdAt: string;
    approvals?: Array<{
      id: string;
      approvalType: string;
      status: string;
      requestReason: string;
      createdAt: string;
      decidedAt?: string | null;
    }>;
    fulfillments?: Array<{
      id: string;
      fulfillmentNumber: string;
      warehouseName: string;
      status: string;
      createdAt: string;
    }>;
    orderFulfillments?: Array<{
      id: string;
      fulfillmentNumber: string;
      warehouseName: string;
      status: string;
      priority?: string;
      createdAt: string;
    }>;
    invoices?: Array<{
      id: string;
      invoiceNumber: string;
      status: string;
      paymentStatus: string;
      grandTotal: string;
    }>;
  };
}

export function OrderTimeline({ order }: OrderTimelineProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <FileText className="w-5 h-5 text-primary mt-0.5 shrink-0" />
        <div className="flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-sm">Order Created ({order.orderNumber})</span>
            <span className="text-xs text-muted-foreground">
              {new Date(order.createdAt).toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
            <span>Current Status:</span>
            <Badge variant="outline">{order.status}</Badge>
          </div>
        </div>
      </div>

      {(order.approvals ?? []).map((app) => (
        <div key={app.id} className="flex items-start gap-3 border-l-2 border-muted pl-4 ml-2">
          {app.status === 'APPROVED' ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
          ) : app.status === 'REJECTED' ? (
            <XCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
          )}
          <div className="flex-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">
                Approval ({app.approvalType}): {app.status}
              </span>
              <span className="text-muted-foreground">
                {new Date(app.decidedAt || app.createdAt).toLocaleString()}
              </span>
            </div>
            <p className="text-muted-foreground mt-0.5">{app.requestReason}</p>
          </div>
        </div>
      ))}

      {(order.orderFulfillments ?? []).map((ful) => (
        <div key={`f20-${ful.id}`} className="flex items-start gap-3 border-l-2 border-muted pl-4 ml-2">
          <Package className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
          <div className="flex-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <Link
                to="/fulfillment/orders/$fulfillmentId"
                params={{ fulfillmentId: ful.id }}
                className="font-medium text-primary hover:underline"
              >
                Warehouse Fulfillment {ful.fulfillmentNumber} ({ful.warehouseName})
              </Link>
              <Badge variant="secondary">{ful.status}</Badge>
            </div>
            <p className="text-muted-foreground mt-0.5">
              Created {new Date(ful.createdAt).toLocaleString()}
            </p>
          </div>
        </div>
      ))}

      {(order.fulfillments ?? []).map((ful) => (
        <div key={ful.id} className="flex items-start gap-3 border-l-2 border-muted pl-4 ml-2">
          <Package className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
          <div className="flex-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">
                Fulfillment {ful.fulfillmentNumber} ({ful.warehouseName})
              </span>
              <Badge variant="secondary">{ful.status}</Badge>
            </div>
            <p className="text-muted-foreground mt-0.5">
              Created {new Date(ful.createdAt).toLocaleString()}
            </p>
          </div>
        </div>
      ))}

      {(order.invoices ?? []).map((inv) => (
        <div key={inv.id} className="flex items-start gap-3 border-l-2 border-muted pl-4 ml-2">
          <Receipt className="w-4 h-4 text-purple-600 mt-0.5 shrink-0" />
          <div className="flex-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">Invoice {inv.invoiceNumber}</span>
              <div className="flex items-center gap-1.5">
                <Badge variant="outline">{inv.status}</Badge>
                <Badge variant={inv.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                  {inv.paymentStatus}
                </Badge>
              </div>
            </div>
            <p className="text-muted-foreground mt-0.5">Total: {inv.grandTotal}</p>
          </div>
        </div>
      ))}

      {order.status === 'COMPLETED' && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 pt-1">
          <CheckCircle2 className="w-4 h-4" />
          Commercial Lifecycle Completed
        </div>
      )}
    </div>
  );
}
