"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import axios from "axios";
import { useAuth } from "@clerk/nextjs";
import Header from "@/components/Header";

const apiBase = process.env.NEXT_PUBLIC_API_URL;

type OrderItem = {
  id?: string;
  name?: string;
  price?: number;
  quantity?: number;
  image?: string;
};

type Order = {
  id: string;
  status?: string;
  total_amount?: string | number;
  cart_items?: OrderItem[] | string;
  created_at?: string;
};

const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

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

export default function OrderPlacedPage() {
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
        const response = await axios.get(`${apiBase}/api/orders/fetch-order/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        setOrder(response.data?.order ?? null);
        if (!response.data?.order) setError("We couldn't find that order.");
      } catch (loadError) {
        if (!cancelled) setError(orderError(loadError));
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
  const total = Number(order?.total_amount ?? 0);
  const status = (order?.status || "placed").replaceAll("_", " ");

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
              Checking your order…
            </p>
          )}

          {!loading && error && (
            <div className="mt-10 rounded-2xl border border-gray-200 bg-white p-8 text-center">
              <p className="text-lg font-semibold">{error}</p>
            </div>
          )}

          {!loading && order && (
            <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
              <p className="text-sm font-semibold uppercase tracking-wide text-green-700">
                Current status
              </p>
              <h1 className="mt-2 text-3xl font-bold capitalize">{status}</h1>
              <p className="mt-2 text-sm text-gray-500">Order {order.id}</p>

              <ul className="mt-6 divide-y divide-gray-100">
                {items.map((item, index) => (
                  <li key={item.id || index} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{item.name || "Item"}</p>
                      <p className="text-sm text-gray-500">Qty {item.quantity ?? 1}</p>
                    </div>
                    <p className="font-semibold">
                      {formatPrice(Number(item.price || 0) * Number(item.quantity || 1))}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex items-center justify-between border-t border-dashed border-gray-200 pt-4">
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
