"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import axios from "axios";
import { SignInButton, useAuth } from "@clerk/nextjs";
import Header from "@/components/Header";

const apiBase = process.env.NEXT_PUBLIC_API_URL;

type OrderItem = {
  id?: string;
  name?: string;
  price?: number | string;
  quantity?: number;
  image?: string;
};

type OrderStatus = "pending" | "accepted" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";

type Order = {
  id: string;
  status?: string;
  total_amount?: string | number;
  cart_items?: OrderItem[] | string;
  created_at?: string;
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-orange-50 text-orange-700",
  accepted: "bg-indigo-50 text-indigo-700",
  preparing: "bg-amber-50 text-amber-700",
  out_for_delivery: "bg-sky-50 text-sky-700",
  delivered: "bg-green-50 text-green-800",
  cancelled: "bg-rose-50 text-rose-700",
};

const STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "out_for_delivery", "delivered"];

const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatWhen(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function readItems(value: Order["cart_items"]): OrderItem[] {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderItem[]) : [];
  } catch {
    return [];
  }
}

function orderError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Could not load this order.";
}

export default function OrderPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setLoading(false);
      setOrder(null);
      setError("Sign in to see this order.");
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = await getToken();
        if (!token) throw new Error("Sign in again to see this order.");
        const response = await axios.get(`${apiBase}/api/orders/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        if (cancelled) return;
        console.log(response.data);
        const fetched = response.data?.order as Order | undefined;
        setOrder(fetched ?? null);
        if (!fetched) setError("Order not found.");
      } catch (loadError) {
        if (!cancelled) {
          setOrder(null);
          setError(orderError(loadError));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, orderId]);

  const items = readItems(order?.cart_items);
  const itemTotal = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );
  const total = order?.total_amount != null && order.total_amount !== "" ? Number(order.total_amount) : itemTotal;
  const status = order?.status || "pending";
  const statusLabel = STATUS_LABEL[status] || status.replaceAll("_", " ");
  const currentStep = STEPS.indexOf(status as OrderStatus);
  const orderedAt = formatWhen(order?.created_at);

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-6">
        <div className="mx-auto max-w-2xl">
          <Link href="/" className="text-sm font-semibold text-green-700">
            ← Back to store
          </Link>

          {loading && (
            <p className="mt-10 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin text-green-700" />
              Loading your order…
            </p>
          )}

          {!loading && error && (
            <div className="mt-10 rounded-2xl border border-gray-200 bg-white p-8 text-center">
              <p className="text-lg font-semibold">{error}</p>
              {!isSignedIn && (
                <Suspense>
                  <SignInButton mode="modal">
                    <button
                      type="button"
                      className="mt-4 rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
                    >
                      Login
                    </button>
                  </SignInButton>
                </Suspense>
              )}
            </div>
          )}

          {!loading && order && (
            <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-green-700">Your order</p>
                  <h1 className="mt-2 text-2xl font-bold">Order {order.id}</h1>
                  {orderedAt && <p className="mt-2 text-sm text-gray-500">Ordered on {orderedAt}</p>}
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold capitalize ${STATUS_STYLE[status] || "bg-gray-100 text-gray-700"}`}
                >
                  {statusLabel}
                </span>
              </div>

              {status === "cancelled" ? (
                <p className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  This order was cancelled.
                </p>
              ) : (
                <ol className="mt-6 grid grid-cols-5 gap-2">
                  {STEPS.map((step, index) => {
                    const reached = currentStep >= index;
                    return (
                      <li key={step} className="text-center">
                        <span className={`block h-1.5 rounded-full ${reached ? "bg-green-700" : "bg-gray-200"}`} />
                        <span
                          className={`mt-2 block text-[11px] leading-tight ${reached ? "font-semibold text-green-800" : "text-gray-400"}`}
                        >
                          {STATUS_LABEL[step]}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}

              <h2 className="mt-8 text-lg font-semibold">Items ({items.reduce((count, item) => count + Number(item.quantity || 1), 0)})</h2>
              {items.length === 0 ? (
                <p className="mt-3 text-sm text-gray-500">No items were saved on this order.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-100">
                  {items.map((item, index) => {
                    const quantity = Number(item.quantity || 1);
                    const price = Number(item.price || 0);
                    return (
                      <li key={item.id || index} className="flex items-center gap-4 py-4">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name || "Item"}
                            className="h-16 w-16 rounded-xl bg-gray-100 object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-green-50 text-2xl">
                            🥬
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{item.name || "Item"}</p>
                          <p className="mt-1 text-sm text-gray-500">
                            {formatPrice(price)} × {quantity}
                          </p>
                        </div>
                        <p className="whitespace-nowrap font-semibold">{formatPrice(price * quantity)}</p>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-2 flex items-center justify-between border-t border-dashed border-gray-200 pt-4">
                <span className="font-bold">Total</span>
                <span className="text-xl font-bold text-green-700">{formatPrice(total)}</span>
              </div>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
