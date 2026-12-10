"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Banknote,
  Check,
  ChevronDown,
  Copy,
  MapPin,
  ShoppingBag,
  ShoppingCart,
  Truck,
} from "lucide-react";

export type OrderStatus =
  | "pending"
  | "accepted"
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
  status: string;
  createdAt: string;
  total: number;
  items: OrderAccordionItem[];
  address?: OrderAccordionAddress;
  paymentMethod?: string;
  statusTimes?: Partial<Record<string, string>>;
};

type OrderAccordionProps = {
  order: OrderAccordionData;
  expanded: boolean;
  onToggle: () => void;
  onStatusChange?: (status: OrderStatus) => void;
};

const DELIVERY_AREA = "14th Avenue, Gaur City 2";

const STATUS_ORDER: OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "delivered",
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const BADGE_LABEL: Record<OrderStatus, string> = {
  ...STATUS_LABEL,
  pending: "New",
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-emerald-50 text-emerald-700",
  accepted: "bg-indigo-50 text-indigo-700",
  preparing: "bg-amber-50 text-amber-700",
  out_for_delivery: "bg-sky-50 text-sky-700",
  delivered: "bg-green-50 text-green-700",
  cancelled: "bg-rose-50 text-rose-700",
};

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: "text-gray-700",
  accepted: "text-indigo-700",
  preparing: "text-amber-700",
  out_for_delivery: "text-sky-700",
  delivered: "text-green-700",
  cancelled: "text-rose-700",
};

const TIMELINE: { status: OrderStatus; label: string }[] = [
  { status: "pending", label: "Order Placed" },
  { status: "accepted", label: "Order Accepted" },
  { status: "preparing", label: "Preparing" },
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

function rupee(amount: number) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "₹0";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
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

function timeAgo(iso?: string) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return "";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return clock(iso).date;
}

function shortId(id: string) {
  const compact = id.replace(/-/g, "");
  if (compact.length <= 10) return id;
  return compact.slice(0, 8).toUpperCase();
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

function addressParts(address?: OrderAccordionAddress) {
  const name = filled(address?.name) || "Customer";
  const place = [filled(address?.tower) && `Tower ${filled(address?.tower)}`, filled(address?.flat) && `Flat ${filled(address?.flat)}`]
    .filter(Boolean)
    .join(", ");
  const area = filled(address?.street) || DELIVERY_AREA;
  const city = [filled(address?.city), filled(address?.state)].filter(Boolean).join(", ");
  const cityLine = [city, filled(address?.pincode)].filter(Boolean).join(" - ");
  const phone = phoneLabel(address?.phone);
  const lines = [name, area, place, cityLine].filter(Boolean);
  const preview = [area, place].filter(Boolean).join(", ");
  const mapQuery = [...lines, phone].filter(Boolean).join(", ");
  return { name, lines, preview, phone, mapQuery };
}

function ItemThumb({ name, image }: { name: string; image?: string }) {
  const [failed, setFailed] = useState(false);
  if (!image || failed) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-lg ring-1 ring-gray-100">
        {itemEmoji(name)}
      </span>
    );
  }
  return (
    <img
      src={image}
      alt=""
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-xl bg-white object-cover ring-1 ring-gray-100"
    />
  );
}

export default function OrderAccordion({ order, expanded, onToggle, onStatusChange }: OrderAccordionProps) {
  const panelId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const status = isOrderStatus(order.status) ? order.status : "pending";
  const known = isOrderStatus(order.status);
  const rank = STATUS_ORDER.indexOf(status);
  const address = addressParts(order.address);
  const when = clock(order.createdAt);
  const ago = timeAgo(order.createdAt);
  const itemCount = order.items.length;
  const total = Number.isFinite(order.total) && order.total > 0
    ? order.total
    : order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cancelled = status === "cancelled";
  const closed = cancelled || status === "delivered";

  useEffect(() => {
    if (!expanded) setMenuOpen(false);
  }, [expanded]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !menuRef.current?.contains(target)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function changeStatus(next: OrderStatus) {
    setMenuOpen(false);
    if (next !== status) onStatusChange?.(next);
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(order.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
    setMenuOpen(false);
  }

  const steps = cancelled
    ? [
        { key: "placed", label: "Order Placed", at: order.createdAt, state: "done" as const },
        {
          key: "cancelled",
          label: "Cancelled",
          at: order.statusTimes?.cancelled,
          state: "current" as const,
        },
      ]
    : TIMELINE.map((step, index) => {
        const at = step.status === "pending" ? order.createdAt : order.statusTimes?.[step.status];
        const state = index < rank || (index === rank && status === "delivered") ? "done" : index === rank ? "current" : "pending";
        return { key: step.status, label: step.label, at, state: state as "done" | "current" | "pending" };
      });

  return (
    <article className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${expanded ? "border-green-200" : "border-gray-200"}`}>
      <div className="flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center lg:gap-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="grid min-w-0 flex-1 grid-cols-2 items-center gap-x-4 gap-y-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-green-600 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1.2fr)_6.25rem_7.25rem] lg:gap-4"
        >
          <span className="col-span-2 flex min-w-0 items-start gap-3 lg:col-span-1 lg:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <ShoppingCart size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-gray-900" title={order.id}>
                  #{shortId(order.id)}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>
                  {known ? BADGE_LABEL[status] : order.status}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-xs text-gray-500">
                {address.name}
                {ago ? ` · ${ago}` : ""}
              </span>
            </span>
            <ChevronDown
              size={18}
              className={`mt-1 shrink-0 text-gray-400 transition-transform lg:hidden ${expanded ? "rotate-180" : ""}`}
            />
          </span>

          <span className="col-span-2 line-clamp-2 min-w-0 text-xs leading-5 text-gray-500 lg:col-span-1 lg:text-sm">
            {address.preview || "Address unavailable"}
          </span>

          <span>
            <span className="block text-base font-bold text-gray-900 lg:text-sm">{rupee(total)}</span>
            <span className="block text-xs text-gray-400">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
          </span>
          <span className="text-right lg:text-left">
            <span className="block text-sm font-semibold text-gray-800">{when.time || "—"}</span>
            <span className="block text-xs text-gray-400">{when.date}</span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:shrink-0">
          <button
            type="button"
            onClick={onToggle}
            aria-label={expanded ? "Collapse order" : "Expand order"}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-50 lg:flex"
          >
            <ChevronDown size={18} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
          <label className="relative w-full lg:w-[9.75rem]">
            <span className="sr-only">Order status</span>
            <select
              value={known ? status : order.status}
              onChange={(event) => {
                const next = event.target.value;
                if (isOrderStatus(next)) changeStatus(next);
              }}
              disabled={!onStatusChange}
              className={`h-11 w-full appearance-none rounded-full border border-gray-200 bg-white pl-3 pr-8 text-xs font-semibold outline-none focus:border-green-600 disabled:cursor-default lg:h-9 ${STATUS_TEXT[status]}`}
            >
              {!known && <option value={order.status}>{order.status}</option>}
              {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((key) => (
                <option key={key} value={key}>
                  {STATUS_LABEL[key]}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
          </label>
        </div>
      </div>

      <div className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div id={panelId} role="region" aria-label={`Details for order ${order.id}`} inert={!expanded} className="min-h-0 overflow-hidden">
          <div className="border-t border-gray-100 bg-[#f7f8fb] px-3 py-4 sm:px-5 sm:py-5">
            <p className="break-all text-xs text-gray-400">
              Order ID <span className="font-medium text-gray-500">{order.id}</span>
            </p>

            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <section>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <ShoppingBag size={15} className="text-gray-400" />
                  Order Items ({itemCount})
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {order.items.length === 0 && <li className="text-sm text-gray-500">No items on this order.</li>}
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3">
                      <ItemThumb name={item.name} image={item.image} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="truncate text-sm font-medium text-gray-900">{item.name}</p>
                          <p className="shrink-0 text-right text-sm font-semibold text-gray-900">
                            {item.mrp != null && item.mrp > item.price && (
                              <span className="mr-1.5 text-xs font-normal text-gray-400 line-through">{rupee(item.mrp * item.quantity)}</span>
                            )}
                            {rupee(item.price * item.quantity)}
                          </p>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-3 text-xs text-gray-400">
                          <span className="truncate">{item.unit || " "}</span>
                          <span className="shrink-0">Qty: {item.quantity}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-3">
                  <span className="text-sm text-gray-500">Total Amount</span>
                  <span className="text-lg font-bold text-gray-900">{rupee(total)}</span>
                </div>
              </section>

              <section className="space-y-5">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <MapPin size={15} className="text-gray-400" />
                    Delivery Address
                  </h3>
                  <div className="mt-3 space-y-0.5 text-sm leading-6 text-gray-600">
                    {address.lines.map((line, index) => (
                      <p key={`${line}-${index}`} className={index === 0 ? "font-semibold text-gray-900" : ""}>
                        {line}
                      </p>
                    ))}
                    {address.phone && (
                      <a href={`tel:${address.phone.replace(/\s/g, "")}`} className="mt-1 inline-block font-medium text-green-700">
                        {address.phone}
                      </a>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.mapQuery)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-green-700"
                  >
                    <MapPin size={14} />
                    View on Map
                  </a>
                </div>

                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <Banknote size={15} className="text-gray-400" />
                    Payment Method
                  </h3>
                  <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                    <Banknote size={14} />
                    {paymentLabel(order.paymentMethod)}
                  </p>
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-gray-900">Order Timeline</h3>
                <ol className="relative mt-4 space-y-4 pl-6">
                  <span className="absolute bottom-2 left-[5px] top-2 w-px bg-gray-200" aria-hidden />
                  {steps.map((step) => {
                    const stamp = clock(step.at).both;
                    const note = step.state === "pending" ? "Pending" : stamp || (step.state === "current" ? "In progress" : "Completed");
                    const dot =
                      step.key === "cancelled"
                        ? "border-rose-500 bg-rose-500"
                        : step.state === "pending"
                          ? "border-gray-300 bg-white"
                          : step.state === "current"
                            ? "border-green-600 bg-white ring-4 ring-green-100"
                            : "border-green-600 bg-green-600";
                    return (
                      <li key={step.key} className="relative">
                        <span className={`absolute -left-6 top-0.5 h-3 w-3 rounded-full border-2 ${dot}`} />
                        <p className={`text-sm font-semibold ${step.state === "pending" ? "text-gray-400" : "text-gray-900"}`}>
                          {step.label}
                        </p>
                        <p className="text-xs text-gray-400">{note}</p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>

            <div className="mt-5 border-t border-gray-200 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Quick Actions</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <ActionButton
                  label="Accept Order"
                  icon={<Check size={15} />}
                  tone="green"
                  disabled={closed || rank !== 0 || !onStatusChange}
                  onClick={() => changeStatus("accepted")}
                />
                <ActionButton
                  label="Mark as Shipped"
                  icon={<Truck size={15} />}
                  tone="sky"
                  disabled={closed || (rank !== 1 && rank !== 2) || !onStatusChange}
                  onClick={() => changeStatus("out_for_delivery")}
                />
                <ActionButton
                  label="Mark as Delivered"
                  icon={<Check size={15} />}
                  tone="green"
                  disabled={closed || rank !== 3 || !onStatusChange}
                  onClick={() => changeStatus("delivered")}
                />
                <div ref={menuRef} className="relative sm:ml-auto">
                  <button
                    type="button"
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    onClick={() => setMenuOpen((open) => !open)}
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-gray-600 hover:bg-white sm:h-10 sm:w-auto"
                  >
                    More Actions
                    <ChevronDown size={15} className={`transition-transform ${menuOpen ? "rotate-180" : ""}`} />
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="z-20 mt-1 w-full rounded-xl border border-gray-200 bg-white p-1 shadow-lg sm:absolute sm:bottom-[calc(100%+6px)] sm:right-0 sm:mt-0 sm:w-52"
                    >
                      <MenuItem
                        label="Mark as Preparing"
                        disabled={closed || rank !== 1 || !onStatusChange}
                        onClick={() => changeStatus("preparing")}
                      />
                      <MenuItem
                        label="Cancel Order"
                        danger
                        disabled={closed || !onStatusChange}
                        onClick={() => changeStatus("cancelled")}
                      />
                      <MenuItem label={copied ? "Copied" : "Copy Order ID"} onClick={copyId} icon={copied ? <Check size={14} /> : <Copy size={14} />} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function ActionButton({
  label,
  icon,
  tone,
  disabled,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  tone: "green" | "sky";
  disabled?: boolean;
  onClick: () => void;
}) {
  const tones = {
    green: "border-green-200 text-green-700 hover:bg-green-50",
    sky: "border-sky-200 text-sky-700 hover:bg-sky-50",
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl border bg-white px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 ${tones[tone]}`}
    >
      {icon}
      {label}
    </button>
  );
}

function MenuItem({
  label,
  onClick,
  disabled,
  danger,
  icon,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? "text-rose-600 hover:bg-rose-50" : "text-gray-700 hover:bg-gray-50"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
