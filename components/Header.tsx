"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, MapPin, Minus, Plus, Search, ShoppingBasket, UserRound, X } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { RootState } from "@/lib/store";
import { decreaseQuantity, increaseQuantity } from "@/lib/features/cart/cartSlice";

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

const cartImage = (value?: string) =>
  value && /^(https?:|\/|data:|blob:)/.test(value) ? value : "";

const SEARCH_HINTS = [
  "plants",
  "gift bags",
  "workout",
  "stationary",
  "birthday gifts",
  "healthy snacks",
  "bouquet",
  "fresh fruits",
  "vegetables",
  "milk",
];

type HeaderProps = {
  search?: string;
  onSearch?: (value: string) => void;
};

const Header = ({ search, onSearch }: HeaderProps) => {
  const dispatch = useDispatch();
  const router = useRouter();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [hintIndex, setHintIndex] = useState(0);
  const [localSearch, setLocalSearch] = useState(search ?? "");
  const userEditedSearch = useRef(false);
  const cart = useSelector((state: RootState) => state.cart.items);
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + chargedPrice(item) * item.quantity, 0);

  const query = onSearch ? search ?? "" : localSearch;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHintIndex((current) => (current + 1) % SEARCH_HINTS.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (search !== undefined) setLocalSearch(search);
  }, [search]);

  useEffect(() => {
    if (onSearch || !userEditedSearch.current) return;
    const trimmed = localSearch.trim();
    if (!trimmed) return;
    const timer = window.setTimeout(() => {
      router.push(`/?search=${encodeURIComponent(trimmed)}`);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [localSearch, onSearch, router]);

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsCartOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCartOpen]);

  return (
    <>
      <header className="sticky top-0 z-20 w-full border-b border-gray-100 bg-white text-gray-900">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center md:gap-5">
          <div className="flex min-w-0 flex-row items-center justify-between gap-3 md:contents">
            <div className="flex min-w-0 shrink flex-col">
              <a href="/" className="block">
                <img
                  src="/grocery-mart-logo.png"
                  alt="Grocery Mart"
                  className="h-14 w-auto max-w-[calc(100vw-8.5rem)] object-contain object-left sm:h-16 md:h-[4.5rem] md:max-w-[240px]"
                />
              </a>
              <span className="mt-0.5 hidden items-center gap-1 text-xs text-gray-500 md:inline-flex">
                <MapPin size={12} className="shrink-0 text-green-700" />
                <span className="truncate">14th Avenue, Gaur City 2</span>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2 md:order-3">
              <Suspense>
                <Show when="signed-out">
                  <SignInButton mode="modal">
                    <button
                      type="button"
                      aria-label="Login"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm transition hover:border-green-600 hover:text-green-700"
                    >
                      <UserRound size={20} strokeWidth={1.75} />
                    </button>
                  </SignInButton>
                </Show>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </Suspense>

              <button
                type="button"
                aria-label={`Cart, ${cartCount} items`}
                onClick={() => setIsCartOpen(true)}
                className={`relative h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm transition hover:border-green-600 hover:text-green-700 ${
                  cartCount > 0 ? "hidden md:flex" : "flex"
                }`}
              >
                <ShoppingBasket size={20} strokeWidth={1.75} />
                {cartCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-green-700 px-1 text-[10px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 focus-within:border-green-600 md:order-2">
            <Search size={18} className="shrink-0 text-gray-400" />
            <span className="relative min-w-0 flex-1">
              <input
                value={query}
                onChange={(event) => {
                  const value = event.target.value;
                  if (onSearch) onSearch(value);
                  else {
                    userEditedSearch.current = true;
                    setLocalSearch(value);
                  }
                }}
                aria-label={SEARCH_HINTS[hintIndex]}
                className="w-full bg-transparent text-sm outline-none"
              />
              {!query && (
                <span
                  key={hintIndex}
                  className="search-hint text-gray-400 pointer-events-none text-red absolute inset-0 flex items-center truncate text-sm"
                >
                  Search "{SEARCH_HINTS[hintIndex]}"
                </span>
              )}
            </span>
          </label>
        </div>
      </header>

      {cartCount > 0 && (
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label={`View cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
          className="fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-green-700 py-1.5 pl-1.5 pr-1.5 text-left shadow-lg md:hidden"
        >
          <span className="flex shrink-0 items-center">
            {cart.slice(0, 3).map((item, index) => {
              const src = cartImage(item.image);
              return (
                <span
                  key={item.id}
                  className={`flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-green-50 ${
                    index > 0 ? "-ml-3" : ""
                  }`}
                >
                  {src ? (
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-lg">🥬</span>
                  )}
                </span>
              );
            })}
          </span>
          <span className="shrink-0 pr-1">
            <span className="block whitespace-nowrap text-sm font-semibold leading-tight text-white">View Cart</span>
            <span className="mt-0.5 block whitespace-nowrap text-xs leading-tight text-white/80">
              {cartCount} {cartCount === 1 ? "Item" : "Items"}
            </span>
          </span>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/40 text-white">
            <ChevronRight size={20} />
          </span>
        </button>
      )}

      <div
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity ${
          isCartOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setIsCartOpen(false)}
      />

      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white text-gray-900 shadow-2xl transition-transform duration-300 ${
          isCartOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">Your basket</h2>
            <p className="text-sm text-gray-500">{cartCount} items</p>
          </div>
          <button
            type="button"
            aria-label="Close basket"
            onClick={() => setIsCartOpen(false)}
            className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBasket size={36} className="text-green-700" />
              <p className="mt-3 font-semibold">Your basket is empty</p>
              <p className="mt-1 text-sm text-gray-500">
                Add groceries and they will show up here.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {cart.map((item) => (
                <li key={item.id} className="flex gap-3">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt=""
                      className="h-16 w-16 rounded-xl bg-[#f3f3f3] object-contain"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-green-50 text-2xl">
                      🥬
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="mt-1 text-sm text-gray-500">
                      {Number(item.mrp_price) > chargedPrice(item) && (
                        <span className="mr-1.5 line-through">{formatPrice(Number(item.mrp_price))}</span>
                      )}
                      {formatPrice(chargedPrice(item))}
                    </p>
                    <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-green-700 px-2 py-1 text-white">
                      <button
                        type="button"
                        aria-label={`Remove one ${item.name}`}
                        onClick={() => dispatch(decreaseQuantity(item.id))}
                      >
                        <Minus size={14} />
                      </button>
                      <span className="min-w-4 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add one ${item.name}`}
                        onClick={() => dispatch(increaseQuantity(item.id))}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold">
                    {formatPrice(chargedPrice(item) * item.quantity)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-gray-100 px-5 py-4">
          <div className="mb-4 flex items-center justify-between text-sm">
            <span className="text-gray-500">Item total</span>
            <span className="font-semibold">{formatPrice(subtotal)}</span>
          </div>
          <Link
            href="/checkout"
            onClick={() => setIsCartOpen(false)}
            className={`block rounded-xl py-3.5 text-center text-sm font-semibold text-white ${
              cart.length === 0
                ? "pointer-events-none bg-gray-300"
                : "bg-green-700 hover:bg-green-800"
            }`}
          >
            Checkout · {formatPrice(subtotal)}
          </Link>
        </div>
      </aside>
    </>
  );
};

export default Header;
