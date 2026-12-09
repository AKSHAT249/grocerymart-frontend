"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bike, IndianRupee, Info, Search, ShoppingCart, Timer, X } from "lucide-react";
import { addresses } from "@/constants";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import { getDateRange } from "@/utils/dateFilters";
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

const addressById = Object.fromEntries(addresses.map((address) => [address.id, address]));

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

  return addressById[String(row.address_id ?? "")];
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

function inDateRange(iso: string, range: DateRange | null) {
  if (!range || !iso || Number.isNaN(new Date(iso).getTime())) return false;
  const key = kolkataParts(iso).key;
  return key >= range.startDate && key <= range.endDate;
}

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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | null>(() => getDateRange("today"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [openId, setOpenId] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadOrders() {
      const token = localStorage.getItem("grocery_admin_token");
      if (!token) {
        setLoading(false);
        setLoadError("Sign in again to see orders.");
        return;
      }

      setLoading(true);
      setLoadError("");
      try {
        const response = await api.get("/api/orders/admin/orders", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        setOrders(asOrderRows(response.data).map(normalizeOrder).filter((order) => order.id));
      } catch (error) {
        if (cancelled) return;
        setOrders([]);
        setLoadError(loadErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOrders();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyDateRange = useCallback((range: DateRange | null) => {
    setDateRange(range);
  }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders
      .filter((order) => inDateRange(order.created_at, dateRange))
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
  }, [dateRange, orders, query, status]);

  const summary = useMemo(() => {
    const inRange = orders.filter((order) => inDateRange(order.created_at, dateRange));
    const pending = inRange.filter((order) => ["pending", "accepted", "preparing"].includes(order.status));
    const onTheWay = inRange.filter((order) => order.status === "out_for_delivery");
    const collected = inRange
      .filter((order) => order.status === "delivered")
      .reduce((sum, order) => sum + Number(order.total_amount), 0);
    return {
      total: inRange.length,
      pending: pending.length,
      onTheWay: onTheWay.length,
      collected,
    };
  }, [dateRange, orders]);

  const selected = rows.find((order) => order.id === openId) ?? null;

  console.log("summary", summary);
  console.log("rows", rows);

  return (
    <div className="-m-4 min-h-full bg-[#f6f5fb] p-4 text-gray-900 sm:-m-6 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold">Orders Dashboard</h2>
            <StatusInfo />
          </div>
          <p className="mt-1 text-sm text-gray-500">Track and manage all orders in real-time.</p>
        </div>
        <DateRangeFilter onApply={applyDateRange} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Orders" value={String(summary.total)} tone="green" icon={<ShoppingCart size={18} />} />
        <StatCard label="Pending Orders" value={String(summary.pending).padStart(2, "0")} tone="violet" icon={<Timer size={18} />} />
        <StatCard label="Out for Delivery" value={String(summary.onTheWay).padStart(2, "0")} tone="sky" icon={<Bike size={18} />} />
        <StatCard label="Amount Collected" value={rupee(summary.collected)} tone="amber" icon={<IndianRupee size={18} />} />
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

      <div className="mt-4 space-y-3">
        {loading && (
          <p className="rounded-2xl border border-gray-200 bg-white px-5 py-12 text-center text-sm text-gray-500">
            Loading orders…
          </p>
        )}
        {!loading && loadError && (
          <p className="rounded-2xl border border-red-100 bg-white px-5 py-12 text-center text-sm text-red-600">
            {loadError}
          </p>
        )}
        {!loading && !loadError && rows.length === 0 && (
          <p className="rounded-2xl border border-gray-200 bg-white px-5 py-12 text-center text-sm text-gray-500">
            No orders match these filters.
          </p>
        )}
        {rows.map((order) => {
          const preview = order.cart_items.slice(0, 3);
          const extra = order.cart_items.length - preview.length;
          const address = order.address;
          return (
            <article
              key={order.id}
              className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 lg:w-64">
                <p className="text-xs font-semibold text-gray-400">#{order.id}</p>
                <div className="mt-2 flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-700">
                    {address?.receiver_name?.slice(0, 1) ?? "?"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{address?.receiver_name ?? "Unknown receiver"}</p>
                    <p className="text-xs text-gray-500">+91 {address?.phone_number ?? "—"}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Tower {address?.tower_name ?? "—"}, Flat {address?.flat_number ?? "—"}
                </p>
              </div>

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {preview.map((item) => (
                  <span
                    key={`${order.id}-${item.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gray-50 px-2 py-1.5 text-xs text-gray-600"
                  >
                    <span className="text-base leading-none">{itemEmoji(item.name)}</span>
                    <span className="max-w-24 truncate">{item.name}</span>
                    <span className="font-semibold text-gray-800">x{item.quantity}</span>
                  </span>
                ))}
                {extra > 0 && <span className="text-xs font-medium text-gray-400">+{extra} more</span>}
              </div>

              <div className="flex items-center justify-between gap-4 lg:w-64 lg:justify-end">
                <div className="text-left lg:text-right">
                  <p className="text-lg font-bold">{rupee(order.total_amount)}</p>
                  <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${isOrderStatus(order.status) ? STATUS_STYLE[order.status] : ""}`}>
                    {isOrderStatus(order.status) ? STATUS_LABEL[order.status] : order.status}
                  </span>
                  <p className="mt-1 text-xs text-gray-400">{formatWhen(order.created_at)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenId(order.id)}
                  className="rounded-full border border-green-200 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-50"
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

function StatCard({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: Tone;
  icon: ReactNode;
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
      <p className="mt-1 text-2xl font-bold">{value}</p>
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
