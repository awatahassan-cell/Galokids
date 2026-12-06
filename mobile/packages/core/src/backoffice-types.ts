/**
 * The rest of what the back office works with.
 *
 * Kept apart from `types.ts`, which describes what a shopper sees. These are
 * the shapes behind the till and the panel: stock movements, suppliers, shift
 * takings, the reports. Written from the Laravel responses.
 */

export interface Expense {
  id: number;
  /** The API requires this, not `description` — which is the optional one. */
  category: string;
  amount: number;
  description: string | null;
  /** The column is `date`, and the API refuses a request without it. */
  date: string;
  created_at: string;
}

/**
 * A coupon, as `/coupons` returns it.
 *
 * camelCase, unlike almost everything else the API sends — the controller
 * formats coupons for the website, which has always asked for them that way.
 * An earlier version of this type was written from the database columns
 * instead (`discount_percentage`, `used_count`) and every field read as
 * `undefined`: the table drew "%undefined", and nothing complained, because
 * the type checker was only ever shown the type.
 *
 * The id is a string for the same reason: the column is a string key.
 */
export interface Coupon {
  id: string;
  code: string;
  discountPercentage: number;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  /** How many times it may be used in all. null means without limit. */
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  minOrderAmount: number;
  timesUsed: number;
}

/**
 * A supplier, as `/suppliers` returns it.
 *
 * What the shop still owes is `debt_balance`. An earlier version of this type
 * called it `balance`, which the API has never sent — so the field read as
 * undefined, every supplier showed as owed nothing, and the one screen that
 * exists to say who the shop owes money to said nobody.
 */
export interface Supplier {
  id: number;
  name: string;
  company?: string | null;
  contact_person?: string | null;
  phone: string | null;
  email?: string | null;
  address?: string | null;
  notes: string | null;
  opening_balance?: number;
  purchases_count?: number;
  total_purchases?: number;
  total_paid?: number;
  /** What the shop still owes: purchases on credit, less payments made. */
  debt_balance: number;
}

/**
 * One line of a purchase, as the server sends it.
 *
 * `cost_price` and `subtotal`, with the product and variation nested — not the
 * `unit_cost` and flat `product_name` the app first assumed.
 */
export interface PurchaseItem {
  id: number;
  product_id: number | null;
  product_variation_id: number | null;
  quantity: number;
  previous_cost: number;
  cost_price: number;
  previous_price: number;
  retail_price: number;
  subtotal: number;
  product?: { id: number; name: string; name_ku: string | null } | null;
  variation?: { id: number; color: string | null; size: string | null } | null;
}

export interface Purchase {
  id: number;
  invoice_number: string;
  supplier_id: number | null;
  supplier_name: string;
  supplier_phone: string | null;
  purchase_date: string;
  total_amount: number;
  paid_amount: number;
  payment_status: 'paid' | 'partial' | 'unpaid';
  payment_method: string | null;
  notes: string | null;
  items: PurchaseItem[];
}

/** What is sent to record a purchase. */
export interface NewPurchase {
  supplier_id?: number | null;
  supplier_name: string;
  supplier_phone?: string | null;
  purchase_date: string;
  payment_method?: string;
  paid_amount?: number;
  notes?: string | null;
  items: {
    product_id: number;
    product_variation_id: number;
    quantity: number;
    cost_price: number;
    retail_price?: number | null;
  }[];
}

export interface SupplierPayment {
  id: number;
  supplier_id: number;
  purchase_id: number | null;
  amount: number;
  payment_date: string;
  payment_method: string | null;
  reference_number: string | null;
  notes: string | null;
  user?: { id: number; name: string } | null;
}

/** A supplier with everything bought from and paid to them. */
export interface SupplierStatement extends Supplier {
  purchases: Purchase[];
  payments: SupplierPayment[];
  total_purchases: number;
  total_paid: number;
  invoice_paid: number;
  direct_paid: number;
}

export interface StockMovement {
  id: number;
  product_variation_id: number;
  product_id: number | null;
  product_name?: string | null;
  type: string;
  quantity_change: number;
  quantity_after: number;
  note: string | null;
  order_id: number | null;
  created_at: string;
}

export interface Shift {
  id: number;
  user_id: number;
  user?: { id: number; name: string } | null;
  status: 'open' | 'closed';
  opening_float: number;
  /** What the cashier counted in the drawer when closing. */
  counted_cash: number | null;
  /** What the till expected to be there. */
  expected_cash: number | null;
  /** counted − expected: negative is a shortage. */
  difference: number | null;
  note: string | null;
  opened_at: string;
  closed_at: string | null;
}

/** The Z-report figures, as the server works them out. */
export interface ShiftSummary {
  orders_count: number;
  cash_sales: number;
  card_sales: number;
  total_sales: number;
  refunds: number;
  cash_in: number;
  cash_out: number;
  opening_float: number;
  expected_cash: number;
}

export interface CashMovement {
  id: number;
  shift_id: number;
  direction: 'in' | 'out';
  amount: number;
  reason: string;
  created_at: string;
}

export interface Review {
  id: number;
  product_id: number;
  customer_name: string | null;
  rating: number;
  comment: string | null;
  verified_purchase: boolean;
  created_at: string;
}

/**
 * An inquiry from the contact form.
 *
 * Read or not is `status` — "unread", "read" or "replied" — not a timestamp.
 * The type used to say `read_at`, which does not exist, so every message read
 * as unread, or every one as read, depending on which way the check was
 * written.
 */
export interface ContactMessage {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  status: 'unread' | 'read' | 'replied';
  created_at: string;
}

export interface ActivityLog {
  id: number;
  /** A dotted name: "settings.updated", "order.refunded". */
  action: string;
  subject_type: string | null;
  subject_id: number | null;
  /** The one-line account of what happened. Not `description`. */
  summary: string | null;
  user_name?: string | null;
  ip?: string | null;
  created_at: string;
}

/* ------------------------------------------------------------ reports --- */

/**
 * One day on the calendar.
 *
 * Written from the actual response, not from what the names suggest: the count
 * is `orders_count` (not `order_count`, which is what the range summary uses),
 * and cost of goods is `cogs`. Guessing at these produced screens that threw
 * rather than screens that were merely wrong.
 */
export interface DailyReportRow {
  day: string;
  revenue: number;
  pos_revenue: number;
  online_revenue: number;
  social_revenue: number;
  orders_count: number;
  items_sold: number;
  /** What customers paid for delivery that day; not part of `revenue`. */
  delivery_fees?: number;
  cogs: number;
  expenses: number;
  net_profit: number;
}

/** `GET /reports/daily` wraps its rows; it does not return a bare array. */
export interface DailyReport {
  from: string;
  to: string;
  days: DailyReportRow[];
}

/** `GET /reports/sales` over a range. */
export interface SalesReport {
  from: string;
  to: string;
  revenue: number;
  pos_revenue: number;
  online_revenue: number;
  social_revenue: number;
  refunded: number;
  /** Collected from customers for the courier. Not in `revenue`, so not in any profit. */
  delivery_fees: number;
  /** Cost of the goods sold. */
  cogs: number;
  gross_profit: number;
  expenses: number;
  /** Gross profit less expenses — the figure the shop actually keeps. */
  net_profit: number;
  order_count: number;
  items_sold: number;
  average_order_value: number;
  top_products?: { id: number; name: string; qty: number; revenue: number }[];
}

export interface CashierReportRow {
  user_id: number | null;
  name: string;
  orders_count: number;
  /** Takings, net of refunds. */
  total: number;
  pos_total: number;
  online_total: number;
  social_total: number;
}

/** `GET /reports/cashiers` wraps its rows too. */
export interface CashierReport {
  from: string;
  to: string;
  cashiers: CashierReportRow[];
  grand_total: number;
}

/**
 * `GET /reports/coupons`: one object for the window, not a list of coupons —
 * a performance row per code, the days they were used on, and the headline
 * figures the dashboard shows.
 */
export interface CouponReport {
  from: string;
  to: string;
  performance: { code: string; uses: number; total_discount: number; total_sales: number; is_active: boolean }[];
  timeline: { day: string; uses: number; discount: number; sales: number }[];
  total_uses: number;
  total_discount: number;
  total_sales_with_coupons: number;
  /** Every order in the window, the denominator for the share that used a coupon. */
  order_count: number;
  conversion_rate: number;
  average_discount_percentage: number;
}

/** What the orders screen puts on its tabs. */
export interface OrderCounts {
  total: number;
  pending?: number;
  processing?: number;
  shipped?: number;
  delivered?: number;
  cancelled?: number;
  returned?: number;
  /** New plus pending: what the shop has not yet acted on. */
  new_and_pending?: number;
}

/** One step in an order's life. */
export interface OrderHistoryEntry {
  id: number;
  from_status: string | null;
  to_status: string;
  note: string | null;
  customer_notified: boolean;
  created_at: string;
  user?: { id: number; name: string } | null;
}

/** What the shop knows about a phone number, at the counter. */
export interface CustomerLookup {
  found: boolean;
  name?: string | null;
  orders_count?: number;
  total_spent?: number;
  last_order_at?: string | null;
}

/** What an exchange answers: the money that changes hands, and both orders. */
export interface ExchangeResult {
  returned_value: number;
  new_value: number;
  /** Positive: collect from the customer. Negative: give back. */
  difference: number;
  replacement_order: { id: number; invoice_no: string | null };
}

/** `POST /products/bulk-discount`: a percentage or a fixed amount off the catalogue. */
export interface BulkDiscountInput {
  /** Which kind of discount. Left out, it is a percentage. */
  discount_type?: 'percentage' | 'fixed';
  /** 1–90 for a percentage; 0 takes every discount in scope off again. Required for `percentage`. */
  percent?: number;
  /** Dinar off each price, for `fixed`; 0 takes every discount in scope off again. Required for `fixed`. */
  amount?: number;
  scope: 'all' | 'category' | 'ids';
  category_id?: number;
  ids?: number[];
  /** Leave products that already have a hand-set discount alone. */
  keep_existing?: boolean;
  /** Round the new price to the nearest this many dinar (default 250). */
  round_to?: 1 | 50 | 100 | 250 | 500 | 1000;
  /** Answer what would change without changing it. */
  dry_run?: boolean;
}

export interface BulkDiscountResult {
  percent: number;
  dry_run: boolean;
  affected: number;
  skipped_existing: number;
  skipped_too_small: number;
  /** Products whose new price is lower than what they cost. */
  below_cost: number;
  /** Variations with their own price, which a discount does not change. */
  variations_with_own_price: number;
  samples: {
    id: number;
    name: string;
    name_ku: string | null;
    price: number;
    old_discount_price: number | null;
    new_discount_price: number | null;
  }[];
}
