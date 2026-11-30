import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Loader2, RefreshCw, Search, Truck } from "lucide-react";
import { api, type AdminModelOrder, type MissedModelOrderSession, type ModelOrderStatus } from "../lib/api";

const STATUS_LABELS: Record<ModelOrderStatus, string> = {
  paid: "Paid",
  needs_review: "Needs review",
  in_production: "In production",
  shipped: "Shipped",
};

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(amount / 100);
}

function shippingAddress(order: AdminModelOrder): string {
  return [
    order.shippingAddressLine1,
    order.shippingAddressLine2,
    order.shippingAddressCity,
    order.shippingAddressState,
    order.shippingAddressPostalCode,
    order.shippingAddressCountry,
  ].filter(Boolean).join(", ");
}

export default function ModelOrdersTab() {
  const [orders, setOrders] = useState<AdminModelOrder[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { status: ModelOrderStatus; trackingNumber: string }>>({});
  const [missed, setMissed] = useState<MissedModelOrderSession[]>([]);
  const [missedChecked, setMissedChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.admin.modelOrders();
      setOrders(result.orders);
      setDrafts(Object.fromEntries(result.orders.map(order => [
        order.id,
        { status: order.status, trackingNumber: order.trackingNumber ?? "" },
      ])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Model orders are unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadOrders(); }, [loadOrders]);

  const checkForMissed = async () => {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.admin.missedModelOrders();
      setMissed(result.sessions);
      setMissedChecked(true);
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : "Stripe order check failed.");
    } finally {
      setChecking(false);
    }
  };

  const importMissed = async (sessionId: string) => {
    setImporting(sessionId);
    setError(null);
    setNotice(null);
    try {
      const result = await api.admin.importModelOrder(sessionId);
      setNotice(result.created ? "The paid order was imported." : "This order was already recorded.");
      await loadOrders();
      setMissed(previous => previous.filter(item => item.sessionId !== sessionId));
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "The order could not be imported.");
    } finally {
      setImporting(null);
    }
  };

  const saveOrder = async (order: AdminModelOrder) => {
    const draft = drafts[order.id];
    if (!draft) return;
    setSaving(order.id);
    setError(null);
    setNotice(null);
    try {
      const result = await api.admin.updateModelOrder(order.id, {
        status: draft.status,
        trackingNumber: draft.trackingNumber.trim() || null,
      });
      setOrders(previous => previous.map(item => item.id === order.id ? result.order : item));
      setDrafts(previous => ({
        ...previous,
        [order.id]: { status: result.order.status, trackingNumber: result.order.trackingNumber ?? "" },
      }));
      setNotice("Order details saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The order could not be updated.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <section aria-label="Model orders" data-testid="model-orders-tab" className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Model orders</h2>
          <p className="mt-1 text-xs text-[#8A9BB0]">Sandbox orders only. Address and customer details are visible to administrators.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#29313b] px-3 py-2 text-xs text-[#c7cdd2] hover:border-[#D1A84B]/50 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh orders
          </button>
          <button
            type="button"
            onClick={() => void checkForMissed()}
            disabled={checking}
            data-testid="button-check-missed-model-orders"
            className="inline-flex items-center gap-2 rounded-lg bg-[#D1A84B] px-3 py-2 text-xs font-semibold text-[#17160f] hover:bg-[#e0bb63] disabled:opacity-50"
          >
            {checking ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            Check Stripe for missed orders
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          <AlertTriangle size={16} /> {error}
        </p>
      )}
      {notice && <p role="status" className="rounded-lg border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-300">{notice}</p>}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-[#8A9BB0]"><Loader2 size={16} className="animate-spin" /> Loading orders…</div>
      ) : (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <p className="rounded-xl border border-[#1B2331] bg-[#0D1422] p-5 text-sm text-[#8A9BB0]">No model orders have been recorded yet.</p>
          ) : orders.map(order => {
            const draft = drafts[order.id] ?? { status: order.status, trackingNumber: order.trackingNumber ?? "" };
            return (
              <article key={order.id} data-testid={`model-order-${order.id}`} className="rounded-xl border border-[#1B2331] bg-[#0D1422] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-white">{order.variantName}</h3>
                      <span data-testid={`model-order-test-badge-${order.id}`} className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-200">TEST</span>
                    </div>
                    <p className="mt-1 break-all font-mono text-[11px] text-[#8A9BB0]">Order {order.id} · Session {order.checkoutSessionId}</p>
                    <p className="mt-2 text-sm text-[#d4d8dc]">{money(order.paidAmount, order.currency)} total <span className="text-[#8A9BB0]">({money(order.shippingAmount, order.currency)} shipping)</span></p>
                    <p className="mt-1 text-xs text-[#8A9BB0]">{order.customerName || "Name not provided"} · {order.customerEmail || "Email not provided"}</p>
                    <p className="mt-1 text-xs leading-5 text-[#8A9BB0]">{shippingAddress(order) || "Shipping address not recorded"}</p>
                    {(order.shippingReviewRequired || order.status === "needs_review") && (
                      <p role="status" data-testid={`model-order-shipping-review-${order.id}`} className="mt-2 text-sm font-medium text-amber-200">
                        Needs review — {order.shippingReviewReason ?? "Shipping address requires review."} Do not produce or ship before review.
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-[#6f7b87]">{new Date(order.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex min-w-[220px] flex-col gap-2">
                    <label className="text-[11px] text-[#8A9BB0]">
                      Status
                      <select
                        aria-label={`Status for ${order.id}`}
                        value={draft.status}
                        onChange={event => setDrafts(previous => ({
                          ...previous,
                          [order.id]: { ...draft, status: event.target.value as ModelOrderStatus },
                        }))}
                        className="mt-1 block w-full rounded-lg border border-[#29313b] bg-[#080d16] px-3 py-2 text-sm text-white"
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label className="text-[11px] text-[#8A9BB0]">
                      Tracking number
                      <input
                        aria-label={`Tracking number for ${order.id}`}
                        value={draft.trackingNumber}
                        onChange={event => setDrafts(previous => ({
                          ...previous,
                          [order.id]: { ...draft, trackingNumber: event.target.value },
                        }))}
                        maxLength={160}
                        className="mt-1 block w-full rounded-lg border border-[#29313b] bg-[#080d16] px-3 py-2 text-sm text-white"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void saveOrder(order)}
                      disabled={saving === order.id}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D1A84B]/40 px-3 py-2 text-xs font-semibold text-[#e4c574] hover:bg-[#D1A84B]/10 disabled:opacity-50"
                    >
                      {saving === order.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      Save order updates
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {missedChecked && (
        <section aria-label="Paid Stripe sessions missing from order records" className="space-y-3 border-t border-[#1B2331] pt-6">
          <div>
            <h3 className="font-semibold text-white">Paid sessions not yet recorded</h3>
            <p className="mt-1 text-xs text-[#8A9BB0]">Recent sandbox model payments with no matching model order. Importing uses the same session-id idempotency check as the webhook.</p>
          </div>
          {missed.length === 0 ? (
            <p className="rounded-xl border border-[#1B2331] bg-[#0D1422] p-4 text-sm text-[#8A9BB0]">No recent paid model sessions are missing from the order list.</p>
          ) : missed.map(session => (
            <article key={session.sessionId} data-testid={`missed-model-order-${session.sessionId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-[#0D1422] p-4">
              <div>
                <p className="font-medium text-white">{session.variantName} <span className="ml-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">TEST</span></p>
                <p className="mt-1 text-sm text-[#c7cdd2]">{money(session.paidAmount, session.currency)} total · {money(session.shippingAmount, session.currency)} shipping</p>
                <p className="mt-1 break-all font-mono text-[11px] text-[#8A9BB0]">{session.sessionId}</p>
              </div>
              <button
                type="button"
                onClick={() => void importMissed(session.sessionId)}
                disabled={importing === session.sessionId}
                data-testid={`button-import-model-order-${session.sessionId}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D1A84B]/40 px-3 py-2 text-xs font-semibold text-[#e4c574] hover:bg-[#D1A84B]/10 disabled:opacity-50"
              >
                {importing === session.sessionId ? <Loader2 size={14} className="animate-spin" /> : <Truck size={14} />}
                Import order
              </button>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
