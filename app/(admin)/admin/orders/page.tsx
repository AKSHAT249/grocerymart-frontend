"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, Clock, Cog, Info, LayoutGrid, Search, Truck } from "lucide-react";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import OrderAccordion, { type OrderStatus as CardStatus } from "@/components/admin/OrderAccordion";
import { TIMEZONE } from "@/utils/dateFilters";
import api from "@/utils/axios";

type OrderStatus = "pending" | "processing" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";
type DateRange = { startDate: string; endDate: string };
type CartItem = { 
  id: string; 
  name: string; 
  quantity: number; 
  mrp_price: number | string; 
  selling_price: number | string; 
  image?: string | null; 
  unit?: string | null; 
  net_quantity?: number | string | null;
};
type OrderAddress = {
  receiver_name?: string;
  phone_number?: string;
  flat_number?: string;
  tower_name?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
};
type AdminOrder = {
  id: string;
  order_number?: string;
  address_id: string;
  cart_items: CartItem[];
  total_amount: number | string;
  created_at: string;
  status: string;
  payment_method?: string;
  status_times?: Partial<Record<string, string>>;
  status_remarks?: Partial<Record<string, string>>;
  address?: OrderAddress;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  preparing: "Preparing",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-orange-50 text-orange-600",
  processing: "bg-sky-50 text-sky-600",
  preparing: "bg-amber-50 text-amber-600",
  out_for_delivery: "bg-sky-50 text-sky-600",
  delivered: "bg-green-50 text-green-600",
  cancelled: "bg-rose-50 text-rose-600",
};

const FILTERS: {
  id: string;
  label: string;
  icon: typeof Clock;
  chip: string;
  iconBox: string;
  spark: string;
  text: string;
}[] = [
  {
    id: "all",
    label: "All Orders",
    icon: LayoutGrid,
    chip: "border-emerald-600 bg-emerald-600 text-white",
    iconBox: "",
    spark: "",
    text: "",
  },
  {
    id: "pending",
    label: "Pending",
    icon: Clock,
    chip: "border-[#f3e2b0] bg-[#fff8e8] text-amber-800",
    iconBox: "bg-amber-100 text-amber-600",
    spark: "text-amber-400",
    text: "text-amber-600",
  },
  {
    id: "processing",
    label: "Preparing",
    icon: Cog,
    chip: "border-sky-200 bg-sky-50 text-sky-800",
    iconBox: "bg-sky-100 text-sky-600",
    spark: "text-sky-400",
    text: "text-sky-600",
  },
  {
    id: "out_for_delivery",
    label: "Out for Delivery",
    icon: Truck,
    chip: "border-violet-200 bg-violet-50 text-violet-800",
    iconBox: "bg-violet-100 text-violet-600",
    spark: "text-violet-400",
    text: "text-violet-600",
  },
  {
    id: "delivered",
    label: "Delivered",
    icon: CircleCheck,
    chip: "border-emerald-200 bg-emerald-50 text-emerald-800",
    iconBox: "bg-emerald-100 text-emerald-600",
    spark: "text-emerald-500",
    text: "text-emerald-600",
  },
];

function matchesStatus(orderStatus: string, filter: string) {
  if (filter === "all") return true;
  if (filter === "pending") return orderStatus === "pending" || orderStatus === "accepted";
  if (filter === "processing") return orderStatus === "processing" || orderStatus === "preparing";
  return orderStatus === filter;
}

const FLOW: [OrderStatus, string, string][] = [
  ["pending", "New / Pending", "Order received, awaiting review"],
  ["processing", "Processing", "Items are being packed"],
  ["out_for_delivery", "Out for Delivery", "Order is on the way"],
  ["delivered", "Delivered", "Order delivered successfully"],
  ["cancelled", "Cancelled", "Order has been cancelled"],
];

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

function textOf(value: unknown) {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  return "";
}

function moneyOf(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

function imageOf(value: string) {
  if (value.startsWith("http") || value.startsWith("/") || value.startsWith("data:") || value.startsWith("blob:")) return value;
  return "";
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
    const rawPrice = row.selling_price ?? row.sellingPrice ?? row.price;
    const selling = rawPrice == null || rawPrice === "" ? Number.NaN : moneyOf(rawPrice);
    const mrp = moneyOf(row.mrp_price ?? row.mrpPrice);
    const quantity = Number(row.quantity);
    const image = imageOf(textOf(row.image ?? row.image_url ?? row.product_image_url));
    return {
      id: String(row.id ?? index),
      name: textOf(row.name),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : Number.NaN,
      selling_price: selling,
      mrp_price: mrp > 0 ? mrp : selling,
      image: image || null,
      unit: textOf(row.unit) || null,
      net_quantity: textOf(row.net_quantity) || null,
    };
  });
}

function readAddress(row: Record<string, unknown>): OrderAddress {
  return {
    receiver_name: textOf(row.recipient_name),
    phone_number: textOf(row.recipient_number),
    flat_number: textOf(row.recipient_flat_number),
    tower_name: textOf(row.recipient_tower_name),
    street: "14th Avenue Road",
    city: "Noida",
    state: "Uttar Pradesh",
    pincode: "201318",
  };
}

function readRemarks(value: unknown) {
  let rows = value;
  if (typeof value === "string") {
    try {
      rows = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(rows)) return undefined;
  const remarks: Record<string, string> = {};
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const status = textOf(row.status);
    const note = textOf(row.remarks);
    if (status && note) remarks[status] = note;
  }
  return Object.keys(remarks).length ? remarks : undefined;
}

function readStatusTimes(row: Record<string, unknown>) {
  const times = {
    accepted: textOf(row.accepted_at),
    preparing: textOf(row.preparing_at),
    out_for_delivery: textOf(row.out_for_delivery_at ?? row.shipped_at),
    delivered: textOf(row.delivered_at),
    cancelled: textOf(row.cancelled_at),
  };
  return Object.values(times).some(Boolean) ? times : undefined;
}

function normalizeOrder(row: Record<string, unknown>): AdminOrder {
  return {
    id: String(row.id ?? ""),
    order_number: textOf(row.order_number) || undefined,
    address_id: String(row.address_id ?? ""),
    cart_items: readItems(row.cart_items),
    total_amount: (row.total_amount as number | string | undefined) ?? (row.total as number | string | undefined) ?? 0,
    created_at: String(row.created_at ?? ""),
    status: String(row.status ?? "pending"),
    payment_method: textOf(row.payment_method ?? row.paymentMethod ?? row.payment_type) || undefined,
    status_times: readStatusTimes(row),
    status_remarks: readRemarks(row.status_history),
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

function orderDayKey(iso: string) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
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

export default function OrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  console.log("orders", orders);
  const [pending, setPending] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [newestFirst, setNewestFirst] = useState(true);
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
      console.log("orderssssssssssss", response.data)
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

  const updateStatus = useCallback(async (id: string, status: CardStatus, remarks: string) => {
    try {
      await api.patch(`/api/orders/orders/${id}/status`, {
        order_id: id,
        status,
        remarks,
      });
    } catch (error) {
      toast.error(loadErrorMessage(error));
      throw error;
    }
    const apply = (list: AdminOrder[]) =>
      list.map((order) =>
        order.id === id
          ? {
              ...order,
              status,
              status_times: { ...order.status_times, [status]: new Date().toISOString() },
              status_remarks: { ...order.status_remarks, [status]: remarks },
            }
          : order
      );
    setOrders((current) => apply(current));
    if (monthCache.current) {
      monthCache.current = { ...monthCache.current, orders: apply(monthCache.current.orders) };
    }
    rangeCache.current.forEach((list, key) => {
      rangeCache.current.set(key, apply(list));
    });
    const label = status in STATUS_LABEL ? STATUS_LABEL[status as OrderStatus] : status;
    toast.success(`Order marked ${label}.`);
  }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders
      .filter((order) => matchesStatus(order.status, status))
      .filter((order) => {
        if (!term) return true;
        const address = order.address;
        return (
          order.id.toLowerCase().includes(term) ||
          address?.receiver_name?.toLowerCase().includes(term) ||
          address?.phone_number?.includes(term)
        );
      })
      .sort((left, right) => {
        const diff = new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
        return newestFirst ? diff : -diff;
      });
  }, [orders, query, status, newestFirst]);

  const counts = useMemo(() => {
    const tally = { pending: 0, processing: 0, out_for_delivery: 0, delivered: 0 };
    for (const order of orders) {
      if (matchesStatus(order.status, "pending")) tally.pending += 1;
      else if (matchesStatus(order.status, "processing")) tally.processing += 1;
      else if (order.status === "out_for_delivery") tally.out_for_delivery += 1;
      else if (order.status === "delivered") tally.delivered += 1;
    }
    return tally;
  }, [orders]);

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
        {FILTERS.filter((filter) => filter.id !== "all").map((filter) => (
          <StatCard
            key={filter.id}
            label={filter.label}
            count={counts[filter.id as keyof typeof counts]}
            total={orders.length}
            icon={filter.icon}
            iconBox={filter.iconBox}
            spark={filter.spark}
            text={filter.text}
            loading={pending}
            onClick={() => setStatus(filter.id)}
          />
        ))}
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
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((filter) => {
            const count = filter.id === "all" ? orders.length : counts[filter.id as keyof typeof counts];
            const Icon = filter.icon;
            const selected = status === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setStatus(filter.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold ${
                  selected ? filter.chip : "border-gray-200 bg-white text-gray-600"
                }`}
              >
                <Icon size={15} />
                {filter.label} ({count})
              </button>
            );
          })}
        </div>
        <select
          value={newestFirst ? "latest" : "oldest"}
          onChange={(event) => setNewestFirst(event.target.value === "latest")}
          className="h-10 shrink-0 rounded-full border border-gray-200 bg-white px-3 text-sm font-medium text-gray-600 outline-none"
        >
          <option value="latest">Sort by: Latest First</option>
          <option value="oldest">Sort by: Oldest First</option>
        </select>
      </div>

      <div className="mt-4 space-y-4" aria-busy={showSkeleton}>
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
        {!showSkeleton && !pending && !loadError && rows.map((order) => (
          <OrderAccordion
            key={order.id}
            expanded={openId === order.id}
            onToggle={() => setOpenId((current) => (current === order.id ? "" : order.id))}
            onStatusChange={(status, remarks) => updateStatus(order.id, status, remarks)}
            order={{
              id: order.id,
              orderNumber: order.order_number,
              status: order.status,
              createdAt: order.created_at,
              total: Number(order.total_amount),
              paymentMethod: order.payment_method,
              statusTimes: order.status_times,
              statusRemarks: order.status_remarks,
              items: order.cart_items.map((item) => {
                const selling = Number(item.selling_price);
                const mrp = Number(item.mrp_price) || 0;
                const pack = [item.net_quantity, item.unit].filter(Boolean).join(" ");
                return {
                  id: item.id,
                  name: item.name,
                  quantity: item.quantity,
                  price: selling,
                  mrp: mrp > selling ? mrp : undefined,
                  unit: pack || undefined,
                  image: item.image || undefined,
                };
              }),
              address: {
                name: order.address?.receiver_name,
                phone: order.address?.phone_number,
                flat: order.address?.flat_number,
                tower: order.address?.tower_name,
                street: order.address?.street,
                city: order.address?.city,
                state: order.address?.state,
                pincode: order.address?.pincode,
              },
            }}
          />
        ))}
      </div>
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
    <article aria-hidden="true" className={`rounded-2xl border border-gray-200 bg-white p-3 sm:p-4 ${visibility}`}>
      <div className="flex items-start gap-3">
        <span className="skeleton-shimmer block h-10 w-10 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <span className="skeleton-shimmer block h-3.5 w-28 rounded" />
          <span className="skeleton-shimmer block h-3 w-36 rounded" />
          <span className="skeleton-shimmer block h-3 w-full max-w-xs rounded sm:hidden" />
        </div>
        <span className="skeleton-shimmer hidden h-9 w-28 rounded-full lg:block" />
      </div>
      <div className="mt-3 flex items-end justify-between lg:hidden">
        <span className="skeleton-shimmer block h-5 w-16 rounded" />
        <span className="skeleton-shimmer block h-8 w-20 rounded" />
      </div>
      <span className="skeleton-shimmer mt-3 block h-11 w-full rounded-full lg:hidden" />
    </article>
  );
}

function StatCard({
  label,
  count,
  total,
  icon: Icon,
  iconBox,
  spark,
  text,
  loading = false,
  onClick,
}: {
  label: string;
  count: number;
  total: number;
  icon: typeof Clock;
  iconBox: string;
  spark: string;
  text: string;
  loading?: boolean;
  onClick: () => void;
}) {
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl border border-gray-200 bg-white p-4 text-left"
    >
      <div className="flex items-center justify-between">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBox}`}>
          <Icon size={18} />
        </span>
        <Spark className={spark} />
      </div>
      <p className="mt-4 text-sm font-medium text-gray-600">{label}</p>
      {loading ? (
        <span className="skeleton-shimmer mt-2 block h-7 w-16 rounded" />
      ) : (
        <p className="mt-1 flex items-end gap-2">
          <span className="text-3xl font-bold text-gray-900">{count}</span>
          <span className={`mb-1 text-xs font-semibold ${text}`}>≈ {percent}%</span>
        </p>
      )}
    </button>
  );
}

function Spark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 72 28" className={`h-7 w-16 ${className}`} aria-hidden>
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
