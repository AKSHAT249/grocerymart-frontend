"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bike, IndianRupee, Info, Search, ShoppingCart, Timer, X } from "lucide-react";
import dayjs from "dayjs";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import { TIMEZONE } from "@/utils/dateFilters";
import api from "@/utils/axios";

type OrderStatus = "pending" | "accepted" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";
type DateRange = { startDate: string; endDate: string };
type Tone = "green" | "violet" | "sky" | "amber";
type CartItem = { id: string; name: string; quantity: number; price: number };
type OrderAddress = {
  receiver_name?: string;
  phone_number?: string;
  flat_number?: string;
  tower_name?: string;
};
type AdminOrder = {
  id: string;
  address_id: string;
  cart_items: CartItem[];
  total_amount: number | string;
  created_at: string;
  status: string;
  address?: OrderAddress;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-orange-50 text-orange-600",
  accepted: "bg-indigo-50 text-indigo-600",
  preparing: "bg-amber-50 text-amber-600",
  out_for_delivery: "bg-sky-50 text-sky-600",
  delivered: "bg-green-50 text-green-600",
  cancelled: "bg-rose-50 text-rose-600",
};

const STATUS_BORDER: Record<OrderStatus, string> = {
  pending: "border-l-orange-400",
  accepted: "border-l-indigo-400",
  preparing: "border-l-amber-400",
  out_for_delivery: "border-l-sky-400",
  delivered: "border-l-green-600",
  cancelled: "border-l-rose-400",
};

const FLOW: [OrderStatus, string, string][] = [
  ["pending", "New / Pending", "Order received, awaiting review"],
  ["accepted", "Accepted", "Order accepted by admin"],
  ["preparing", "Preparing", "Items are being packed"],
  ["out_for_delivery", "Out for Delivery", "Order is on the way"],
  ["delivered", "Delivered", "Order delivered successfully"],
  ["cancelled", "Cancelled", "Order has been cancelled"],
];

function isOrderStatus(status: string): status is OrderStatus {
  return status in STATUS_LABEL;
}

function asOrderRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === "object") {
    const record = payload as { orders?: unknown; data?: unknown; rows?: unknown };
    if (Array.isArray(record.orders)) return record.orders as Record<string, unknown>[];
    if (Array.isArray(record.data)) return record.data as Record<string, unknown>[];
    if (Array.isArray(record.rows)) return record.rows as Record<string, unknown>[];
  }
  return [];
}

function readItems(value: unknown): CartItem[] {
  let rows: unknown = value;
  if (typeof value === "string") {
    try {
      rows = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(rows)) return [];
  return rows.map((item, index) => {
    const row = item as Record<string, unknown>;
    return {
      id: String(row.id ?? index),
      name: String(row.name ?? "Item"),
      quantity: Number(row.quantity ?? 1),
      price: Number(row.price ?? 0),
    };
  });
}

function readAddress(row: Record<string, unknown>): OrderAddress | undefined {
  const nested = row.address;
  if (nested && typeof nested === "object") {
    const address = nested as Record<string, unknown>;
    return {
      receiver_name: String(address.receiver_name ?? address.recipient_name ?? ""),
      phone_number: String(address.phone_number ?? address.recipient_phone ?? address.recipient_number ?? ""),
      flat_number: String(address.flat_number ?? address.recipient_flat_number ?? ""),
      tower_name: String(address.tower_name ?? address.recipient_tower_name ?? ""),
    };
  }

  const fromRow: OrderAddress = {
    receiver_name: String(row.receiver_name ?? row.recipient_name ?? ""),
    phone_number: String(row.phone_number ?? row.recipient_phone ?? ""),
    flat_number: String(row.flat_number ?? row.recipient_flat_number ?? ""),
    tower_name: String(row.tower_name ?? row.recipient_tower_name ?? ""),
  };
  if (fromRow.receiver_name || fromRow.phone_number || fromRow.flat_number || fromRow.tower_name) {
    return fromRow;
  }
}

function normalizeOrder(row: Record<string, unknown>): AdminOrder {
  return {
    id: String(row.id ?? ""),
    address_id: String(row.address_id ?? ""),
    cart_items: readItems(row.cart_items ?? row.cartItems),
    total_amount: (row.total_amount as number | string | undefined) ?? (row.total as number | string | undefined) ?? 0,
    created_at: String(row.created_at ?? ""),
    status: String(row.status ?? "pending"),
    address: readAddress(row),
  };
}

function loadErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { status?: number; data?: { message?: unknown } } }).response;
    const message = response?.data?.message;
    if (typeof message === "string" && message) return message;
    if (response?.status) return `Could not load orders (${response.status}).`;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Could not load orders.";
}

function kolkataParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    key: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")} ${get("dayPeriod")}`,
    day: `${get("day")} ${new Date(iso).toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}`,
  };
}

function todayKey() {
  return kolkataParts(new Date().toISOString()).key;
}

function formatWhen(iso: string) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return "";
  const parts = kolkataParts(iso);
  if (parts.key === todayKey()) return `Today, ${parts.time}`;
  return `${parts.day}, ${parts.time}`;
}

function orderDayKey(iso: string) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return "";
  return kolkataParts(iso).key;
}

function ordersInRange(list: AdminOrder[], range: DateRange) {
  return list.filter((order) => {
    const key = orderDayKey(order.created_at);
    return key >= range.startDate && key <= range.endDate;
  });
}

function rangeKey(range: DateRange) {
  return `${range.startDate}|${range.endDate}`;
}

function covers(window: DateRange, range: DateRange) {
  return range.startDate >= window.startDate && range.endDate <= window.endDate;
}

function pastMonthWindow(): DateRange {
  const today = dayjs().tz(TIMEZONE).startOf("day");
  return {
    startDate: today.subtract(1, "month").format("YYYY-MM-DD"),
    endDate: today.format("YYYY-MM-DD"),
  };
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

type OrderWindow = { startDate: string; endDate: string; orders: AdminOrder[] };

function rupee(amount: number | string) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

function itemEmoji(name: string) {
  const text = name.toLowerCase();
  if (text.includes("milk")) return "🥛";
  if (text.includes("egg")) return "🥚";
  if (text.includes("tomato")) return "🍅";
  if (text.includes("banana")) return "🍌";
  if (text.includes("apple")) return "🍎";
  if (text.includes("bread")) return "🍞";
  if (text.includes("oil")) return "🫙";
  if (text.includes("rice") || text.includes("atta") || text.includes("dal")) return "🌾";
  if (text.includes("cola") || text.includes("coke")) return "🥤";
  if (text.includes("spinach") || text.includes("broccoli") || text.includes("coriander")) return "🥬";
  return "🛒";
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [pending, setPending] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [openId, setOpenId] = useState("");
  const monthCache = useRef<OrderWindow | null>(null);
  const rangeCache = useRef(new Map<string, AdminOrder[]>());
  const requestId = useRef(0);
  const lastRange = useRef<DateRange | null>(null);

  const applyDateRange = useCallback(async (range: DateRange | null) => {
    if (!range?.startDate || !range?.endDate) return;
    lastRange.current = range;
    const id = ++requestId.current;

    const month = monthCache.current;
    if (month && covers(month, range)) {
      setOrders(ordersInRange(month.orders, range));
      setLoadError("");
      setPending(false);
      setShowSkeleton(false);
      return;
    }

    const saved = rangeCache.current.get(rangeKey(range));
    if (saved) {
      setOrders(saved);
      setLoadError("");
      setPending(false);
      setShowSkeleton(false);
      return;
    }

    setPending(true);
    setLoadError("");
    const started = Date.now();
    const timer = window.setTimeout(() => {
      if (requestId.current === id) setShowSkeleton(true);
    }, 200);

    try {
      const token = localStorage.getItem("grocery_admin_token");
      if (!token) throw new Error("Sign in again to see orders.");
      const seed = pastMonthWindow();
      const fetchWindow = !monthCache.current && covers(seed, range) ? seed : range;
      const response = await api.get("/api/orders/fetch-all-orders", {
        params: { startDate: fetchWindow.startDate, endDate: fetchWindow.endDate },
      });
      if (requestId.current !== id) return;
      const next = asOrderRows(response.data).map(normalizeOrder).filter((order) => order.id);
      if (!monthCache.current && fetchWindow === seed) {
        monthCache.current = { ...fetchWindow, orders: next };
      } else if (!monthCache.current) {
        monthCache.current = { startDate: range.startDate, endDate: range.endDate, orders: next };
      } else {
        rangeCache.current.set(rangeKey(range), next);
      }
      const elapsed = Date.now() - started;
      if (elapsed >= 200 && elapsed - 200 < 400) await wait(400 - (elapsed - 200));
      if (requestId.current !== id) return;
      const cachedMonth = monthCache.current;
      setOrders(cachedMonth && covers(cachedMonth, range) ? ordersInRange(cachedMonth.orders, range) : next);
      setShowSkeleton(false);
      setPending(false);
    } catch (error) {
      if (requestId.current !== id) return;
      setOrders([]);
      setShowSkeleton(false);
      setPending(false);
      setLoadError(loadErrorMessage(error));
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  const retry = () => {
    const range = lastRange.current;
    if (!range) return;
    rangeCache.current.delete(rangeKey(range));
    if (
      monthCache.current?.startDate === range.startDate &&
      monthCache.current?.endDate === range.endDate
    ) {
      monthCache.current = null;
    }
    applyDateRange(range);
  };

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders
      .filter((order) => (status === "all" ? true : order.status === status))
      .filter((order) => {
        if (!term) return true;
        const address = order.address;
        return (
          order.id.toLowerCase().includes(term) ||
          address?.receiver_name?.toLowerCase().includes(term) ||
          address?.phone_number?.includes(term)
        );
      })
      .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime());
  }, [orders, query, status]);

  const summary = useMemo(() => {
    const pending = orders.filter((order) => ["pending", "accepted", "preparing"].includes(order.status));
    const onTheWay = orders.filter((order) => order.status === "out_for_delivery");
    const collected = orders
      .filter((order) => order.status === "delivered")
      .reduce((sum, order) => sum + Number(order.total_amount), 0);
    return {
      total: orders.length,
      pending: pending.length,
      onTheWay: onTheWay.length,
      collected,
    };
  }, [orders]);

  const selected = rows.find((order) => order.id === openId) ?? null;

  return (
    <div className="-m-4 min-h-full bg-[#f6f5fb] p-4 text-gray-900 sm:-m-6 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold">Orders Dashboard</h2>
            {pending ? (
              <span className="skeleton-shimmer inline-block h-3.5 w-8 rounded" />
            ) : (
              <span className="text-sm font-medium text-gray-400">{orders.length}</span>
            )}
            <StatusInfo />
          </div>
          <p className="mt-1 text-sm text-gray-500">Track and manage all orders in real-time.</p>
        </div>
        <DateRangeFilter onApply={applyDateRange} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Orders" value={String(summary.total)} tone="green" icon={<ShoppingCart size={18} />} loading={pending} />
        <StatCard label="Pending Orders" value={String(summary.pending).padStart(2, "0")} tone="violet" icon={<Timer size={18} />} loading={pending} />
        <StatCard label="Out for Delivery" value={String(summary.onTheWay).padStart(2, "0")} tone="sky" icon={<Bike size={18} />} loading={pending} />
        <StatCard label="Amount Collected" value={rupee(summary.collected)} tone="amber" icon={<IndianRupee size={18} />} loading={pending} />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <Search size={16} className="shrink-0 text-gray-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by Order ID or customer"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-600"
        >
          <option value="all">Filter</option>
          {FLOW.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 space-y-2.5" aria-busy={showSkeleton}>
        {showSkeleton && (
          <>
            <p className="sr-only">Loading orders</p>
            {Array.from({ length: 6 }, (_, index) => (
              <OrderCardSkeleton key={index} index={index} />
            ))}
          </>
        )}
        {!showSkeleton && !pending && loadError && (
          <div className="rounded-[10px] border border-red-100 bg-white px-3 py-4 text-sm text-red-600">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-3 h-8 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Retry
            </button>
          </div>
        )}
        {!showSkeleton && !pending && !loadError && orders.length === 0 && (
          <p className="rounded-[10px] border border-gray-200 bg-white px-3 py-4 text-sm text-gray-500">
            No orders for this range. Try another date or change the filters.
          </p>
        )}
        {!showSkeleton && !pending && !loadError && orders.length > 0 && rows.length === 0 && (
          <p className="rounded-[10px] border border-gray-200 bg-white px-3 py-4 text-sm text-gray-500">
            No orders match these filters.
          </p>
        )}
        {!showSkeleton && !pending && !loadError && rows.map((order) => {
          const preview = order.cart_items.slice(0, 2);
          const units = order.cart_items.reduce((sum, item) => sum + item.quantity, 0);
          const address = order.address;
          const border = isOrderStatus(order.status) ? STATUS_BORDER[order.status] : "border-l-gray-300";
          return (
            <article
              key={order.id}
              className={`flex min-h-[168px] flex-col gap-2.5 rounded-[10px] border border-gray-200 border-l-[3px] bg-white p-3 ${border}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">#{order.id}</p>
                  <p className="text-xs text-gray-400">{formatWhen(order.created_at)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${isOrderStatus(order.status) ? STATUS_STYLE[order.status] : "bg-gray-100 text-gray-600"}`}>
                  {isOrderStatus(order.status) ? STATUS_LABEL[order.status] : order.status}
                </span>
              </div>
              <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{address?.receiver_name || "Unknown receiver"}</p>
                  <p className="truncate text-xs text-gray-500">+91 {address?.phone_number || "—"}</p>
                  <p className="truncate text-xs text-gray-500">
                    Tower {address?.tower_name || "—"}, Flat {address?.flat_number || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">{units} units · {order.cart_items.length} items</p>
                  <p className="text-lg font-bold">{rupee(order.total_amount)}</p>
                </div>
                <div className="space-y-1.5">
                  {preview.map((item) => (
                    <div key={`${order.id}-${item.id}`} className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-gray-50 text-sm">
                        {itemEmoji(item.name)}
                      </span>
                      <span className="truncate text-xs text-gray-600">
                        {item.name} <span className="font-semibold text-gray-800">x{item.quantity}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 border-t border-gray-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => setOpenId(order.id)}
                  className="h-8 min-w-20 rounded-lg border border-green-200 px-3 text-xs font-semibold text-green-700 hover:bg-green-50"
                >
                  View Details
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setOpenId("")}>
          <aside
            className="flex h-full w-full max-w-md flex-col bg-white"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <p className="text-xs font-semibold text-gray-400">#{selected.id}</p>
                <h3 className="mt-1 text-xl font-bold">{isOrderStatus(selected.status) ? STATUS_LABEL[selected.status] : selected.status}</h3>
                <p className="text-sm text-gray-500">{formatWhen(selected.created_at)}</p>
              </div>
              <button type="button" aria-label="Close details" onClick={() => setOpenId("")} className="rounded-full p-2 text-gray-500 hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 text-sm">
              <section>
                <h4 className="font-semibold">Receiver</h4>
                <p className="mt-2">{selected.address?.receiver_name}</p>
                <p className="text-gray-500">+91 {selected.address?.phone_number}</p>
                <p className="mt-1 text-gray-500">
                  Flat {selected.address?.flat_number}, Tower {selected.address?.tower_name}
                </p>
              </section>
              <section>
                <h4 className="font-semibold">Items</h4>
                <ul className="mt-3 space-y-3">
                  {selected.cart_items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3">
                      <span>
                        {itemEmoji(item.name)} {item.name}
                        <span className="text-gray-400"> × {item.quantity}</span>
                      </span>
                      <span className="font-semibold">{rupee(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex justify-between border-t border-dashed border-gray-200 pt-3 font-bold">
                  <span>Total</span>
                  <span className="text-green-700">{rupee(selected.total_amount)}</span>
                </div>
              </section>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function StatusInfo() {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !rootRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;

    const fit = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      const current = new DOMMatrix(getComputedStyle(panel).transform).m41 || 0;
      const margin = 12;
      let next = 0;
      const left = rect.left - current;
      const right = rect.right - current;
      if (right > window.innerWidth - margin) next = window.innerWidth - margin - right;
      if (left + next < margin) next = margin - left;
      setShift(next);
    };

    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Order status flow"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-8 w-8 items-center justify-center rounded-full ${
          open ? "bg-white text-green-700" : "text-gray-400 hover:bg-white hover:text-green-700"
        }`}
      >
        <Info size={18} />
      </button>
      {open && (
        <div
          ref={panelRef}
          style={{ transform: `translateX(${shift}px)` }}
          className="absolute left-0 top-10 z-30 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-gray-200 bg-white p-3 shadow-xl"
        >
          <p className="text-sm font-semibold">Order status flow</p>
          <ul className="mt-2 space-y-2">
            {FLOW.map(([key, label, hint]) => (
              <li key={key}>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[key]}`}>
                  {label}
                </span>
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function OrderCardSkeleton({ index }: { index: number }) {
  const visibility = index >= 5 ? "hidden lg:block" : index >= 4 ? "hidden md:block" : "";
  return (
    <article
      aria-hidden="true"
      className={`flex min-h-[168px] flex-col gap-2.5 rounded-[10px] border border-gray-200 border-l-[3px] border-l-[#E2E8F0] bg-white p-3 ${visibility}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <span className="skeleton-shimmer block h-3.5 w-[110px] rounded" />
          <span className="skeleton-shimmer block h-3 w-16 rounded" />
        </div>
        <span className="skeleton-shimmer block h-6 w-16 rounded-full" />
      </div>
      <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="space-y-2">
          <span className="skeleton-shimmer block h-3.5 w-28 rounded" />
          <span className="skeleton-shimmer block h-3 w-24 rounded" />
        </div>
        <div className="space-y-2">
          <span className="skeleton-shimmer block h-3 w-20 rounded" />
          <span className="skeleton-shimmer block h-6 w-24 rounded" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="skeleton-shimmer block h-6 w-6 rounded" />
            <span className="skeleton-shimmer block h-3 w-24 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <span className="skeleton-shimmer block h-6 w-6 rounded" />
            <span className="skeleton-shimmer block h-3 w-20 rounded" />
          </div>
        </div>
      </div>
      <div className="flex gap-2 border-t border-gray-100 pt-2.5">
        <span className="skeleton-shimmer block h-8 w-20 rounded-lg" />
        <span className="skeleton-shimmer block h-8 w-20 rounded-lg" />
      </div>
    </article>
  );
}

function StatCard({
  label,
  value,
  tone,
  icon,
  loading = false,
}: {
  label: string;
  value: string;
  tone: Tone;
  icon: ReactNode;
  loading?: boolean;
}) {
  const tones: Record<Tone, string> = {
    green: "bg-green-50 text-green-700",
    violet: "bg-violet-50 text-violet-700",
    sky: "bg-sky-50 text-sky-700",
    amber: "bg-amber-50 text-amber-700",
  };
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
        <Spark />
      </div>
      <p className="mt-4 text-xs font-medium text-gray-500">{label}</p>
      {loading ? (
        <span className="skeleton-shimmer mt-2 block h-7 w-16 rounded" />
      ) : (
        <p className="mt-1 text-2xl font-bold">{value}</p>
      )}
    </article>
  );
}

function Spark() {
  return (
    <svg viewBox="0 0 72 28" className="h-7 w-16 text-green-500" aria-hidden>
      <path
        d="M2 20 C10 20, 14 8, 22 12 S34 24, 42 14 S58 6, 70 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
