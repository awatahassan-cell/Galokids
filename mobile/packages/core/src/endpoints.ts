import { apiRequest } from './client';
import {
  Category,
  LoginResult,
  NewOrder,
  Order,
  Paginated,
  Product,
  TrackedOrder,
  User,
} from './types';

/* ------------------------------------------------------------ auth --- */

export const auth = {
  /** Email or phone, plus a password. Back office accounts sign in this way. */
  login: (login: string, password: string) =>
    apiRequest<LoginResult>('login', {
      method: 'POST',
      body: { login, password },
      anonymous: true,
    }),

  /** A customer signs in with a code instead. */
  sendOtp: (phone: string) =>
    apiRequest<{ success: boolean; message: string }>('send-otp', {
      method: 'POST',
      body: { phone },
      anonymous: true,
    }),

  verifyOtp: (phone: string, code: string) =>
    apiRequest<{ success: boolean; verification_token?: string; message: string }>('verify-otp', {
      method: 'POST',
      body: { phone, code },
      anonymous: true,
    }),

  /**
   * The token from verify-otp, exchanged for a session.
   *
   * The phone number alone is not enough and never was: without the token
   * anyone could ask to be signed in as any number.
   */
  loginWithPhone: (phone: string, verificationToken: string, name?: string) =>
    apiRequest<LoginResult>('login-with-phone', {
      method: 'POST',
      body: { phone, verification_token: verificationToken, name },
      anonymous: true,
    }),

  me: () => apiRequest<User>('user'),

  logout: () => apiRequest<void>('logout', { method: 'POST' }),
};

/* -------------------------------------------------------- catalogue --- */

export const catalogue = {
  products: (params: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: number;
    inStock?: boolean;
    sort?: 'newest' | 'price_asc' | 'price_desc' | 'name_asc';
    /** 0 unisex, 1 boy, 2 girl — as the shop stores it. */
    gender?: number;
    colors?: string[];
    sizes?: string[];
    minPrice?: number;
    maxPrice?: number;
    /** Back office only: include the ones taken off the website. */
    includeInactive?: boolean;
  } = {}) =>
    apiRequest<Paginated<Product>>('products', {
      query: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        search: params.search,
        category_id: params.categoryId,
        in_stock: params.inStock ? 1 : undefined,
        sort: params.sort,
        gender: params.gender,
        colors: params.colors?.length ? params.colors : undefined,
        sizes: params.sizes?.length ? params.sizes : undefined,
        min_price: params.minPrice,
        max_price: params.maxPrice,
        include_inactive: params.includeInactive ? 1 : undefined,
      },
    }),

  product: (id: number) => apiRequest<Product>(`products/${id}`),

  /**
   * Leave a review. Signed in, it is tied to the account (and marked verified
   * when they bought the piece; a second review edits the first); otherwise it
   * goes in under the name given.
   */
  addReview: (input: { product_id: number; rating: number; comment?: string; customer_name?: string }) =>
    apiRequest<{ id: number }>('reviews', { method: 'POST', body: input }),

  /**
   * Only what changed since the till last synced.
   *
   * Oldest change first, so a till many pages behind walks forward and can
   * remember where it got to rather than starting over each time.
   */
  productsChangedSince: (since: string, page = 1, limit = 100) =>
    apiRequest<Paginated<Product>>('products', {
      query: { updated_since: since, page, limit, include_inactive: 1 },
    }),

  categories: () => apiRequest<Category[]>('categories'),

  bestSellers: (limit = 10) => apiRequest<Product[]>('products/best-sellers', { query: { limit } }),
};

/* ----------------------------------------------------------- orders --- */

export const orders = {
  list: (params: {
    page?: number;
    limit?: number;
    channel?: 'pos' | 'online' | 'social';
    status?: string;
    search?: string;
    mine?: boolean;
    from?: string;
    to?: string;
  } = {}) =>
    apiRequest<Paginated<Order>>('orders', {
      query: {
        from: params.from,
        to: params.to,
        page: params.page ?? 1,
        limit: params.limit ?? 25,
        channel: params.channel,
        status: params.status,
        search: params.search,
        mine: params.mine ? 1 : undefined,
      },
    }),

  get: (id: number) => apiRequest<Order>(`orders/${id}`),

  /**
   * Follow an order without signing in.
   *
   * Open to anyone, so the server insists on both the order number and the
   * phone number recorded against it — guessing sequential ids gets you
   * nothing. It answers 404 for a wrong pair rather than saying which half was
   * wrong, which is also why this returns a slimmer shape than `get`.
   *
   * The phone must be in canonical form; pass it through `normalizePhone`
   * first. The server compares digits, so `0750…` and `964750…` are different
   * strings to it and a customer typing the number the way they say it aloud
   * would be told their own order does not exist.
   */
  track: (id: number | string, phone: string) =>
    apiRequest<TrackedOrder>('orders/track', {
      query: { id, phone },
      anonymous: true,
    }),

  /**
   * Ring up a sale.
   *
   * Give `idempotency_key` for anything a till might retry. The server returns
   * the order it already has rather than creating a second one — the
   * difference between a customer being charged once and twice.
   */
  create: (order: NewOrder, timeoutMs?: number) =>
    apiRequest<Order>('orders', { method: 'POST', body: order, timeoutMs }),

  updateStatus: (id: number, status: string) =>
    apiRequest<Order>(`orders/${id}`, { method: 'PUT', body: { status } }),
};

/* -------------------------------------------------------- shop info --- */

export const shop = {
  settings: () => apiRequest<Record<string, unknown>>('settings', { anonymous: true }),

  /**
   * Write shop settings. Admin only; the server checks.
   *
   * A partial map: only the keys sent are touched, so saving the banner
   * cannot blank the shop's address. Arrays and objects are JSON-encoded
   * server side, which is how `hero_slides` is stored.
   */
  updateSettings: (values: Record<string, unknown>) =>
    apiRequest<{ message?: string }>('settings', { method: 'PUT', body: values }),

  /**
   * What delivery would cost, and the basket total above which it is free
   * (`free_over`, 0 when the shop has no free-delivery threshold). The
   * governorate is optional: without one the shop's default rate is quoted.
   */
  shippingQuote: (governorate: string | undefined, subtotal: number) =>
    apiRequest<{ fee: number; free_over: number; default_fee: number }>('shipping/quote', {
      query: { governorate: governorate || undefined, subtotal },
      anonymous: true,
    }),

  /**
   * Check a discount code against the basket before the order is placed, with
   * the same limits the order enforces. Rejects with the server's own
   * (Kurdish) reason when the code cannot be used.
   */
  validateCoupon: (code: string, subtotal: number, phone?: string) =>
    apiRequest<{ valid: boolean; coupon: { code: string; discountPercentage: number; minOrderAmount: number } }>(
      'coupons/validate',
      { method: 'POST', body: { code, subtotal, phone } }
    ),
};

export const api = { auth, catalogue, orders, shop };
