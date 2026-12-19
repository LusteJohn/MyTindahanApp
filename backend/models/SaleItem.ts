/**
 * Model for the `sale_items` table.
 * Line items belonging to a sale.
 *
 * `product_name` is captured at sale time so the line item stays
 * meaningful even if the product is later renamed or removed.
 */

export interface SaleItem {
  id: number;
  sale_id: number;
  product_id: number | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  unit_cost_centavos: number | null;
}

export interface NewSaleItem {
  sale_id: number;
  product_id?: number | null;
  product_name: string;
  quantity: number;
  unit_price?: number;
  subtotal?: number;
  unit_cost_centavos?: number | null;
}

export interface UpdateSaleItem {
  sale_id?: number;
  product_id?: number | null;
  product_name?: string;
  quantity?: number;
  unit_price?: number;
  subtotal?: number;
  unit_cost_centavos?: number | null;
}