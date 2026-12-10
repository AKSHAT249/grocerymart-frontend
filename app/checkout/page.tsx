"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Minus, Plus } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { useAuth } from "@clerk/nextjs";
import { RootState } from "@/lib/store";
import { clearCart, decreaseQuantity, increaseQuantity } from "@/lib/features/cart/cartSlice";
import DeliveryAddress, {
  emptyDelivery,
  isDeliveryComplete,
  type DeliveryDetails,
} from "@/components/DeliveryAddress";
import Header from "@/components/Header";

const shippingCharges = 0;
const handlingCharges = 0;
const apiBase = process.env.NEXT_PUBLIC_API_URL;

const formatPrice = (price: number) => {
  const amount = Number(price);
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const chargedPrice = (item: { selling_price?: number; price?: number }) => {
  const amount = Number(item.selling_price ?? item.price);
  return Number.isFinite(amount) ? amount : 0;
};

function OrderPlacedPop() {
  return (
    <main className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white px-6 text-center text-gray-900">
      <span
        className="absolute h-3 w-3 rounded-full bg-green-300"
        style={{ top: "32%", left: "30%", animation: "order-spark 0.7s ease-out both" }}
      />
      <span
        className="absolute h-2.5 w-2.5 rounded-full bg-green-500"
        style={{ top: "28%", right: "28%", animation: "order-spark 0.8s ease-out 0.1s both" }}
      />
      <span
        className="absolute h-2 w-2 rounded-full bg-green-200"
        style={{ bottom: "34%", left: "26%", animation: "order-spark 0.75s ease-out 0.15s both" }}
      />
      <span
        className="absolute h-3 w-3 rounded-full bg-green-400"
        style={{ bottom: "30%", right: "24%", animation: "order-spark 0.85s ease-out 0.05s both" }}
      />
      <div
        className="flex h-28 w-28 items-center justify-center rounded-full bg-green-700 text-5xl text-white shadow-[0_16px_40px_rgba(21,128,61,0.35)]"
        style={{ animation: "order-pop 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) both" }}
      >
        ✓
      </div>
      <h1
        className="mt-6 text-3xl font-bold"
        style={{ animation: "order-rise 0.45s ease-out 0.25s both" }}
      >
        Order placed
      </h1>
      <p
        className="mt-2 text-sm text-gray-500"
        style={{ animation: "order-rise 0.45s ease-out 0.4s both" }}
      >
        Your groceries are on the way.
      </p>
    </main>
  );
}

function orderError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Could not place the order.";
}

export default function CheckoutPage() {
  const dispatch = useDispatch();
  const router = useRouter();
  const { getToken } = useAuth();
  const searchParams = useSearchParams();
  const orderPlaced = searchParams.get("placed") === "1";
  const [delivery, setDelivery] = useState<DeliveryDetails>(emptyDelivery);
  const [deliveryError, setDeliveryError] = useState("");
  const [placing, setPlacing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const cart = useSelector((state: RootState) => state.cart.items);
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + chargedPrice(item) * item.quantity, 0);
  const grandTotal = subtotal + shippingCharges + handlingCharges;

  const placeOrder = async () => {
    if (!isDeliveryComplete(delivery) || !delivery.addressId) {
      setDeliveryError("Choose a saved address with the receiver name, phone, flat number, and tower.");
      return;
    }

    setPlacing(true);
    setDeliveryError("");
    try {
      const token = await getToken();
      if (!token) {
        setDeliveryError("Sign in again to place this order.");
        return;
      }

      const response = await axios.post(
        `${apiBase}/api/orders/place-order`,
        {
          cartItems: cart.map((item) => {
            const selling = chargedPrice(item);
            const mrp = Number(item.mrp_price) || selling;
            return {
              id: item.id,
              name: item.name,
              price: selling,
              selling_price: selling,
              mrp_price: mrp,
              quantity: item.quantity,
              net_quantity: item.net_quantity,
              unit: item.unit,
              image: item.image,
            };
          }),
          address_id: delivery.addressId,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const orderId = response.data?.order?.id;
      if (!orderId) {
        setDeliveryError("The order was saved, but we couldn't open it.");
        return;
      }

      setShowSuccess(true);
      dispatch(clearCart());
      window.setTimeout(() => {
        router.replace(`/order-placed/${orderId}`);
      }, 1700);
    } catch (error) {
      setDeliveryError(orderError(error));
    } finally {
      setPlacing(false);
    }
  };

  useEffect(() => {
    if (cart.length > 0 && orderPlaced) {
      router.replace("/checkout");
    }
  }, [cart.length, orderPlaced, router]);

  if (showSuccess) {
    return <OrderPlacedPop />;
  }

  if (orderPlaced && cart.length === 0) {
    return (
      <>
      <Header />
      <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center text-gray-900">
        <p className="text-5xl">✅</p>
        <h1 className="mt-4 text-2xl font-bold">Order placed</h1>
        <p className="mt-2 max-w-sm text-sm text-gray-500">
          Your groceries are confirmed. Shipping and handling stayed at ₹0.00.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800"
        >
          Back to store 33
        </Link>
      </main>
      </>
    );
  }

  if (cart.length === 0) {
    return (
      <>
      <Header />
      <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center text-gray-900">
        <p className="text-5xl">🛒</p>
        <h1 className="mt-4 text-2xl font-bold">Your basket is empty</h1>
        <p className="mt-2 text-sm text-gray-500">
          Add a few groceries before checking out.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800"
        >
          Back to store 11
        </Link>
      </main>
      </>
    );
  }

  return (
    <>
    <Header />
    <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="text-sm font-semibold text-green-700">
          ← Back to store 22
        </Link>
        <h1 className="mt-3 text-3xl font-bold">Checkout</h1>
        <p className="mt-2 text-gray-500">Review your groceries and the final bill.</p>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <DeliveryAddress
              value={delivery}
              onChange={(next) => {
                setDelivery(next);
                setDeliveryError("");
              }}
            />
            {deliveryError && (
              <p className="text-sm text-red-600">{deliveryError}</p>
            )}
          <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
            <h2 className="mb-6 text-xl font-semibold">Your items ({itemCount})</h2>
            <div className="divide-y divide-gray-100">
              {cart.map((item) => (
                <div key={item.id} className="flex items-center gap-4 py-5 first:pt-0 last:pb-0">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-20 w-20 rounded-xl bg-[#f3f3f3] object-contain"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-green-50 text-3xl">
                      🥬
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{item.name}</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {Number(item.mrp_price) > chargedPrice(item) && (
                        <span className="mr-1.5 line-through">{formatPrice(Number(item.mrp_price))}</span>
                      )}
                      {formatPrice(chargedPrice(item))} per item
                    </p>
                    <div className="mt-3 inline-flex items-center gap-2 rounded-lg bg-green-700 px-2 py-1.5 text-white">
                      <button
                        type="button"
                        aria-label={`Remove one ${item.name}`}
                        onClick={() => dispatch(decreaseQuantity(item.id))}
                      >
                        <Minus size={15} />
                      </button>
                      <span className="min-w-4 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add one ${item.name}`}
                        onClick={() => dispatch(increaseQuantity(item.id))}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-nowrap font-semibold">
                    {formatPrice(chargedPrice(item) * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
          </section>
          </div>

          <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-6">
            <h2 className="mb-6 text-xl font-semibold">Bill details</h2>
            <div className="space-y-4 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">Item total</span>
                <span className="font-medium">{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">Shipping charges</span>
                <span className="font-medium">{formatPrice(shippingCharges)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">Handling charges</span>
                <span className="font-medium">{formatPrice(handlingCharges)}</span>
              </div>
              <div className="flex justify-between gap-3 border-t border-dashed border-gray-200 pt-4">
                <span className="font-bold">Grand total</span>
                <span className="text-xl font-bold text-green-700">
                  {formatPrice(grandTotal)}
                </span>
              </div>
            </div>
            <p className="mt-6 rounded-xl bg-green-50 p-3 text-sm text-green-800">
              Shipping and handling are ₹0.00 on this order.
            </p>
            <button
              type="button"
              onClick={placeOrder}
              disabled={placing}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-green-700 py-3.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
            >
              {placing && <Loader2 size={16} className="animate-spin" />}
              {placing ? "Placing order…" : `Place order · ${formatPrice(grandTotal)}`}
            </button>
          </aside>
        </div>
      </div>
    </main>
    </>
  );
}
