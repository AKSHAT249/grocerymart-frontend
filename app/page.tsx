
"use client";

import { useMemo, useState } from "react";
import { useEffect } from "react";
import axios from "axios";
import { useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import ItemCard from "@/components/ItemCard";
import Checkout from "@/components/Checkout";
import CategoryCard from "@/components/CategoryCard";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/lib/store";
import { increment, decrement, incrementByAmount, decrementByAmount, reset } from "@/lib/features/counter/counterSlice";
import Header from "@/components/Header";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
interface Product {
  id: string;
  name: string;
  description: string;
  category_id: string;
  mrp_price: string;
  selling_price: string;
  product_image_url: string | null;
  unit: string;
  net_quantity: string;
  is_available: boolean;
  subcategory_id: string;
}

interface Category {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  is_available: boolean;
}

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

function CategoryCardSkeleton() {
  return (
    <div className="flex flex-col items-center gap-2" aria-hidden>
      <div className="aspect-square w-full animate-pulse rounded-2xl bg-gray-100" />
      <div className="h-3 w-16 animate-pulse rounded-full bg-gray-100" />
    </div>
  );
}

export default function Home() {
  const dispatch = useDispatch();
  const router = useRouter();
  const { getToken } = useAuth();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showCheckout, setShowCheckout] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [total, setTotal] = useState<number>(0);


  useEffect(() => {
    if (!placedOrderId) return;
    if (window.sessionStorage.getItem("order-animation-done") === placedOrderId) {
      setPlacedOrderId(null);
      return;
    }

    const orderId = placedOrderId;
    const timer = window.setTimeout(() => {
      window.sessionStorage.setItem("order-animation-done", orderId);
      router.replace(`/orders/${orderId}`);
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [placedOrderId, router]);

  useEffect(() => {
      const fetchAllProducts = async () => {
        const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/products`);
          setAllProducts(response.data);
          setFilteredProducts(response.data);
          // const categories = [
          //   "All",
          //   ...new Set(response.data.map((product: Product) => product.category)),
          // ];
          // setAllCategories(categories as string[]);

      };
      fetchAllProducts();
  }, []);


  useEffect(() => {
    const fetchCategories = async () => {
      await new Promise((resolve) => setTimeout(resolve, 12000));
      try {
        const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/categories/active`);
        setAllCategories(response?.data?.data as Category[]);
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCategories();
  }, []);

  useEffect(() => {
    let pricing = 0

    for (const productKey in cart) {
      const product = allProducts.find((product) => product.id === productKey);
      if (product) {
        pricing += parseInt(product.selling_price) * (cart[productKey as keyof typeof cart] as number);
      }
    }
    setTotal(pricing);
  }, [cart])

  useEffect(() => {
    const fromUrl = searchParams.get("search");
    if (fromUrl) setSearch(fromUrl);
  }, [searchParams]);

  useEffect(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      setFilteredProducts(allProducts);
      return;
    }
    setFilteredProducts(
      allProducts.filter((product) => product.name.toLowerCase().includes(term))
    );
  }, [search, allProducts]);

  function changeQuantity(id: string, amount: number) {
    setCart((current: { [key: string]: number }) => {
      const next = { ...current };
      const quantity = (next[id as keyof typeof next] || 0) + amount;
      if (quantity <= 0) delete next[id];
      else next[id] = quantity;
      return next;
    });
  }

  useEffect(() => {
    setCartCount(Object.values(cart).reduce((acc, curr) => acc + curr, 0));
  }, [cart])

  const cartItems = useMemo(
    () =>
      Object.entries(cart).flatMap(([id, quantity]) => {
        const product = allProducts.find((item) => item.id === id);
        if (!product) return [];
        const selling = Number(product.selling_price);
        const mrp = Number(product.mrp_price);
        const sellingPrice = Number.isFinite(selling) ? selling : 0;
        return [
          {
            id: product.id,
            name: product.name,
            price: sellingPrice,
            selling_price: sellingPrice,
            mrp_price: Number.isFinite(mrp) ? mrp : sellingPrice,
            quantity,
            image: product.product_image_url || "",
            net_quantity: product.net_quantity,
            unit: product.unit,
          },
        ];
      }),
    [cart, allProducts]
  );

  console.log("cartItemssssssssssssssss", cartItems)

  async function placeOrder(addressId: string) {
    setOrderError("");
    setPlacingOrder(true);
    try {
      const token = await getToken();
      if (!token) {
        setOrderError("Sign in again to place this order.");
        return;
      }

      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/api/orders/place-order`,
        {
          address_id: addressId,
          cartItems,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const orderId = response.data?.order?.id;
      if (!orderId) {
        setOrderError("The order was saved, but we couldn't open it.");
        return;
      }

      setCart({});
      setPlacedOrderId(orderId);
    } catch (error) {
      const message = axios.isAxiosError(error) ? error.response?.data?.message : "";
      setOrderError(typeof message === "string" && message ? message : "Could not place the order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  const showOrderAnimation =
    placedOrderId !== null &&
    (typeof window === "undefined" || window.sessionStorage.getItem("order-animation-done") !== placedOrderId);

  if (showOrderAnimation) {
    return <OrderPlacedPop />;
  }

  if (showCheckout) {
    return (
      <Checkout
        cartItems={cartItems}
        onBack={() => setShowCheckout(false)}
        onPlaceOrder={placeOrder}
        onChangeQuantity={changeQuantity}
        placing={placingOrder}
        placeError={orderError}
      />
    );
  }

  return (
    <main className="min-h-screen bg-white pb-28 text-gray-900">
      <Header search={search} onSearch={setSearch} />

      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-12">
        <p className="mb-2 text-sm font-semibold text-green-700">
          YOUR NEIGHBOURHOOD STORE
        </p>
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">
          Daily essentials, made simple.
        </h1>
        <p className="mt-3 text-sm text-gray-500 sm:text-base">
          The things you need, from your local store.
        </p>

      </section>



      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        {!search.trim() && (
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
          {categoriesLoading
            ? Array.from({ length: 7 }, (_, index) => <CategoryCardSkeleton key={index} />)
            : allCategories.map((item) => (
                <CategoryCard
                  key={item.id}
                  id={item.id}
                  name={item.name}
                  imageUrl={item.image_url || ""}
                />
              ))}
        </div>
        )}

        <div className="mb-5 mt-5 flex items-center justify-between">
          <h2 className="text-xl font-bold">Popular essentials</h2>
          <span className="text-sm text-gray-500">
            {allProducts.length} allProducts
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
          {filteredProducts.map((product) => (
            <ItemCard
              key={product.id}
              product={product}
              quantity={cart[product.id] || 0}
              onAdd={() => changeQuantity(product.id, 1)}
              onRemove={() => changeQuantity(product.id, -1)}
            />
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <p className="py-16 text-center text-gray-500">
            No allProducts found. Try another search.
          </p>
        )}
      </section>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-20 z-30 w-fit min-w-[50%] max-w-[90%] mx-auto rounded-full bg-green-600 px-2 py-1.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center">
              {cartItems.slice(-3).map((item, index) => (
                <span
                  key={item.id}
                  className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-green-50 ${
                    index > 0 ? "-ml-3" : ""
                  }`}
                  style={{ zIndex: index + 1 }}
                >
                  {item.image ? (
                    <img src={item.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-base">🥬</span>
                  )}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="whitespace-nowrap text-base font-bold leading-tight text-white">View cart</h2>
              <p className="mt-0.5 whitespace-nowrap text-xs font-medium leading-tight text-white/80">
                {cartCount} {cartCount === 1 ? "item" : "items"}
              </p>
            </div>
            <button
              type="button"
              aria-label="View cart"
              onClick={() => setShowCheckout(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/40 bg-transparent text-white border-0 bg-white/10 backdrop-blur-[54px]"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
