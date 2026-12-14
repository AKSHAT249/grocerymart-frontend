"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Banknote,
  Check,
  ChevronDown,
  Clock3,
  ExternalLink,
  History,
  MapPin,
  Package,
  ShoppingBag,
  Trash2,
  Truck,
  UserRound,
} from "lucide-react";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "processing"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type OrderAccordionItem = {
  id: string;
  name: string;
  quantity: number;
  price: number;
  mrp?: number;
  unit?: string;
  image?: string;
};

export type OrderAccordionAddress = {
  name?: string;
  phone?: string;
  flat?: string;
  tower?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
};

export type OrderAccordionData = {
  id: string;
  orderNumber?: string;
  status: string;
  createdAt: string;
  total: number;
  items: OrderAccordionItem[];
  address?: OrderAccordionAddress;
  paymentMethod?: string;
  statusTimes?: Partial<Record<string, string>>;
  statusRemarks?: Partial<Record<string, string>>;
};

type OrderAccordionProps = {
  order: OrderAccordionData;
  expanded: boolean;
  onToggle: () => void;
  onStatusChange?: (status: OrderStatus, remarks: string) => void | Promise<void>;
};

type DetailTab = "items" | "delivery" | "timeline";

const NA = "NA";

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Just Arrived",
  accepted: "Accepted",
  processing: "Processing",
  preparing: "Preparing",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_PILL: Record<OrderStatus, string> = {
  pending: "bg-[#fff1cc] text-amber-700",
  accepted: "bg-indigo-50 text-indigo-700",
  processing: "bg-sky-50 text-sky-700",
  preparing: "bg-sky-50 text-sky-700",
  out_for_delivery: "bg-sky-50 text-sky-700",
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-rose-50 text-rose-600",
};

const STATUS_DOT: Record<OrderStatus, string> = {
  pending: "bg-amber-500",
  accepted: "bg-indigo-500",
  processing: "bg-sky-500",
  preparing: "bg-sky-500",
  out_for_delivery: "bg-sky-500",
  delivered: "bg-emerald-500",
  cancelled: "bg-rose-500",
};

const PROGRESS: { status: OrderStatus; label: string }[] = [
  { status: "pending", label: "Order Placed" },
  { status: "processing", label: "Processing" },
  { status: "out_for_delivery", label: "Out for Delivery" },
  { status: "delivered", label: "Delivered" },
];

function isOrderStatus(status: string): status is OrderStatus {
  return status in STATUS_LABEL;
}

function filled(value?: string) {
  const text = value?.trim();
  return text ? text : "";
}

function orNA(value?: string | number | null) {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : NA;
  const text = value?.trim();
  return text ? text : NA;
}

function rupee(amount: number) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "₹0";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function clock(iso?: string) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return { time: "", date: "", both: "" };
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const time = `${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()}`;
  const day = `${get("month")} ${get("day")}, ${get("year")}`;
  return { time, date: day, both: `${time} · ${day}` };
}

function phoneLabel(phone?: string) {
  const digits = filled(phone).replace(/\D/g, "");
  if (!digits) return "";
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  return `+91 ${local}`;
}

function paymentLabel(value?: string) {
  const text = filled(value);
  if (!text) return "Cash on Delivery";
  const key = text.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "cod" || key === "cash" || key === "cash_on_delivery") return "Cash on Delivery";
  return text.replaceAll("_", " ");
}

function placeLine(address?: OrderAccordionAddress) {
  const flat = filled(address?.flat);
  const tower = filled(address?.tower);
  const parts = [flat ? `Flat ${flat}` : "", tower ? `Tower ${tower}` : ""].filter(Boolean);
  return parts.join(", ");
}

function areaLine(address?: OrderAccordionAddress) {
  return [filled(address?.street), filled(address?.city)].filter(Boolean).join(", ");
}

function ItemThumb({ name, image }: { name: string; image?: string }) {
  const [failed, setFailed] = useState(false);
  if (!image || failed) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[10px] font-semibold text-gray-400 ring-1 ring-gray-100">
        {NA}
      </span>
    );
  }
  return (
    <img
      src={image}
      alt={name || NA}
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-xl bg-white object-cover ring-1 ring-gray-100"
    />
  );
}

function StatusMark({ status }: { status: OrderStatus }) {
  const icon =
    status === "delivered" ? (
      <Check size={13} strokeWidth={2.5} />
    ) : status === "processing" || status === "preparing" || status === "out_for_delivery" ? (
      <Package size={13} />
    ) : status === "cancelled" ? (
      <Trash2 size={13} />
    ) : (
      <Clock3 size={13} />
    );
  return (
    <span className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${STATUS_PILL[status]}`}>
      {icon}
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function OrderAccordion({ order, expanded, onToggle, onStatusChange }: OrderAccordionProps) {
  const panelId = useId();
  const itemsRef = useRef<HTMLElement>(null);
  const deliveryRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<DetailTab>("items");
  const [saving, setSaving] = useState(false);
  const status = isOrderStatus(order.status) ? order.status : "pending";
  const known = isOrderStatus(order.status);
  const justArrived = status === "pending";
  const addressName = orNA(order.address?.name);
  const phone = phoneLabel(order.address?.phone);
  const place = placeLine(order.address);
  const area = areaLine(order.address);
  const when = clock(order.createdAt);
  const itemCount = order.items.length;
  const total = Number.isFinite(order.total) ? order.total : Number.NaN;
  const orderLabel = filled(order.orderNumber) || order.id;
  const cancelled = status === "cancelled";
  const closed = cancelled || status === "delivered";
  const mapQuery = [place, area, filled(order.address?.state), filled(order.address?.pincode)].filter(Boolean).join(", ");

  useEffect(() => {
    if (!expanded) setTab("items");
  }, [expanded]);

  async function changeStatus(next: OrderStatus, remarks: string) {
    if (next === status || !onStatusChange || saving) return;
    setSaving(true);
    try {
      await onStatusChange(next, remarks);
    } catch {
      return;
    } finally {
      setSaving(false);
    }
  }

  const rankStatus = status === "preparing" || status === "accepted" ? "processing" : status;
  const progressRank = PROGRESS.findIndex((step) => step.status === rankStatus);
  const remarkFor = (key: string) =>
    filled(order.statusRemarks?.[key]) || (key === "processing" ? filled(order.statusRemarks?.preparing) : "");

  const steps = cancelled
    ? [
        { key: "placed", label: "Order Placed", at: order.createdAt, state: "done" as const, remarks: remarkFor("pending") },
        { key: "cancelled", label: "Cancelled", at: order.statusTimes?.cancelled, state: "current" as const, remarks: remarkFor("cancelled") },
      ]
    : PROGRESS.map((step, index) => {
        const at =
          step.status === "pending"
            ? order.createdAt
            : step.status === "processing"
              ? order.statusTimes?.processing || order.statusTimes?.preparing
              : order.statusTimes?.[step.status];
        const state = index < progressRank || status === "delivered" ? "done" : index === progressRank ? "current" : "pending";
        return {
          key: step.status,
          label: step.label,
          at,
          state: state as "done" | "current" | "pending",
          remarks: remarkFor(step.status),
        };
      });

  function openTab(next: DetailTab) {
    setTab(next);
    const target = next === "items" ? itemsRef : next === "delivery" ? deliveryRef : timelineRef;
    target.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  const primary =
    status === "pending" || status === "accepted"
      ? { label: "Accept & Start Preparing", next: "processing" as const, remarks: "Order accepted and preparation started.", icon: <Check size={16} /> }
      : status === "processing" || status === "preparing"
        ? { label: "Mark Out for Delivery", next: "out_for_delivery" as const, remarks: "Order is out for delivery.", icon: <Truck size={16} /> }
        : status === "out_for_delivery"
          ? { label: "Mark as Delivered", next: "delivered" as const, remarks: "Order delivered successfully.", icon: <Check size={16} /> }
          : null;

  return (
    <article
      className={`@container overflow-hidden rounded-2xl border shadow-sm ${
        "border-gray-200 bg-white"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex w-full items-start gap-3 px-4 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 @min-[980px]:items-center @min-[980px]:gap-5 @min-[980px]:px-5"
      >
        <span className={`mt-4 h-2.5 w-2.5 shrink-0 rounded-full @min-[980px]:mt-0 ${known ? STATUS_DOT[status] : "bg-gray-300"}`} />

        <span className="flex min-w-0 flex-1 flex-col gap-3 @min-[980px]:flex-row @min-[980px]:items-center @min-[980px]:gap-6">
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShoppingBag size={18} />
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-bold text-gray-900" title={orderLabel}>
                  #{orderLabel}
                </span>
                {justArrived && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-700">
                    NEW · JUST ARRIVED
                  </span>
                )}
              </span>
              <span className="mt-0.5 block truncate text-xs text-gray-500">
                {when.time || NA}
                {" · "}
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>
            </span>
          </span>

          <span className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <UserRound size={15} className="shrink-0 text-gray-400" />
              <span className="truncate">{addressName}</span>
            </span>
            <span className="mt-0.5 block truncate pl-[23px] text-xs text-gray-500">{phone || NA}</span>
          </span>

          <span className="flex min-w-0 items-center gap-2 text-sm text-gray-500">
            <MapPin size={15} className="shrink-0 text-gray-400" />
            <span className="truncate">{place || area || NA}</span>
          </span>

          <span className="flex items-center justify-between gap-3 @min-[980px]:contents">
            <span className="text-lg font-bold text-emerald-600">{Number.isFinite(total) ? rupee(total) : NA}</span>
            <StatusMark status={known ? status : "pending"} />
          </span>
        </span>

        <ChevronDown size={18} className={`mt-3 shrink-0 text-gray-400 transition-transform @min-[980px]:mt-0 ${expanded ? "rotate-180" : ""}`} />
      </button>

      <div className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div id={panelId} role="region" aria-label={`Details for order ${orderLabel}`} inert={!expanded} className="min-h-0 overflow-hidden">
          <div className="border-t border-gray-100 px-4 pb-4 pt-1 @min-[860px]:px-5 @min-[860px]:pb-5">
            <div className="flex gap-6 border-b border-black/5">
              {(
                [
                  ["items", `Items (${itemCount})`, ShoppingBag],
                  ["delivery", "Delivery", MapPin],
                  ["timeline", "Timeline", Clock3],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => openTab(id)}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-1 py-3 text-sm font-semibold ${
                    tab === id ? "border-emerald-600 text-emerald-700" : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-8 pt-5 @min-[900px]:grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,0.9fr)] @min-[900px]:gap-10">
              <section ref={itemsRef}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900">Order Items</h3>
                  <span className="text-xs text-gray-400">
                    {itemCount} {itemCount === 1 ? "item" : "items"}
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-black/5">
                  {order.items.length === 0 && <li className="py-3 text-sm text-gray-500">{NA}</li>}
                  {order.items.map((item) => {
                    const line = Number.isFinite(item.price) ? item.price * item.quantity : Number.NaN;
                    const detail = [filled(item.unit), Number.isFinite(item.price) ? rupee(item.price) : ""].filter(Boolean).join(" · ");
                    return (
                      <li key={item.id} className="flex items-center gap-3 py-3">
                        <ItemThumb name={item.name} image={item.image} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900">{orNA(item.name)}</p>
                          <p className="mt-0.5 truncate text-xs text-gray-400">{detail || NA}</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-gray-900">{Number.isFinite(line) ? rupee(line) : NA}</p>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-1 flex items-center justify-between border-t border-black/5 pt-3">
                  <span className="text-sm text-gray-500">Total Amount</span>
                  <span className="text-lg font-bold text-emerald-600">{Number.isFinite(total) ? rupee(total) : NA}</span>
                </div>
              </section>

              <section ref={deliveryRef}>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <MapPin size={15} className="text-emerald-600" />
                  Delivery Address
                </h3>
                <div className="mt-4 space-y-2.5 text-sm text-gray-700">
                  <p className="flex items-center gap-2.5 font-semibold text-gray-900">
                    <UserRound size={15} className="text-gray-400" />
                    {addressName}
                  </p>
                  <p className="pl-[26px] text-gray-500">{phone || NA}</p>
                  <p className="flex items-start gap-2.5">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-gray-400" />
                    <span>
                      <span className="block">{place || NA}</span>
                      {area && <span className="mt-0.5 block text-gray-500">{area}</span>}
                    </span>
                  </p>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery || "14th Avenue Road, Noida")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MapPin size={13} />
                  View on Map
                  <ExternalLink size={12} />
                </a>
                <div className="mt-5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <Banknote size={15} className="text-gray-400" />
                    Payment Method
                  </h3>
                  <p className="mt-3 inline-flex items-center rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700">
                    {paymentLabel(order.paymentMethod)}
                  </p>
                </div>
              </section>

              <section ref={timelineRef}>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <Clock3 size={15} className="text-gray-400" />
                  Order Progress
                </h3>
                <ol className="relative mt-4 space-y-4 pl-6">
                  <span className="absolute bottom-2 left-[7px] top-2 w-px bg-gray-200" aria-hidden />
                  {steps.map((step) => {
                    const stamp = clock(step.at).both;
                    const done = step.state === "done" || step.state === "current";
                    const dot = cancelled && step.key === "cancelled"
                      ? "border-rose-500 bg-rose-500 text-white"
                      : step.state === "pending"
                        ? "border-gray-300 bg-white text-transparent"
                        : justArrived
                          ? "border-amber-500 bg-amber-500 text-white"
                          : "border-emerald-600 bg-emerald-600 text-white";
                    return (
                      <li key={step.key} className="relative">
                        <span className={`absolute -left-6 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 ${dot}`}>
                          {done && step.state !== "pending" ? <Check size={9} strokeWidth={3} /> : null}
                        </span>
                        <p className={`text-sm font-semibold ${step.state === "pending" ? "text-gray-400" : "text-gray-900"}`}>{step.label}</p>
                        {stamp ? <p className="text-xs text-gray-400">{stamp}</p> : null}
                        {step.remarks ? <p className="text-xs text-gray-500">{step.remarks}</p> : null}
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>

            <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-4 @min-[720px]:flex-row @min-[720px]:items-center">
              {primary && (
                <button
                  type="button"
                  disabled={!onStatusChange || saving}
                  onClick={() => changeStatus(primary.next, primary.remarks)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {primary.icon}
                  {saving ? "Updating…" : primary.label}
                </button>
              )}
              {!closed && (
                <button
                  type="button"
                  disabled={!onStatusChange || saving}
                  onClick={() => changeStatus("cancelled", "Order cancelled by admin.")}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={15} />
                  Cancel Order
                </button>
              )}
              <button
                type="button"
                onClick={() => openTab("timeline")}
                className="inline-flex h-11 items-center justify-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-800 @min-[720px]:ml-auto"
              >
                <History size={15} />
                View Full History
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
