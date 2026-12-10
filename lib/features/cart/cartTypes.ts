export interface CartItem {
    id: string;
    name: string;
    mrp_price: number;
    selling_price: number;
    image?: string;
    quantity: number;
    net_quantity?: number | string | null;
    unit?: string | null;
  }
  
  export interface CartState {
    items: CartItem[];
  }