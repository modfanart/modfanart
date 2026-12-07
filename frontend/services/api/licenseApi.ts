// src/services/api/licensesApi.ts
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '..';

export interface License {
  id: string;
  order_item_id: string;
  artwork_id: string;
  buyer_id: string;
  seller_id: string;
  license_type: string;
  contract_pdf_url: string;
  expires_at?: string | null;
  is_active: boolean;
  revoked_at?: string | null;
  created_at: string;

  // expanded fields (joined)
  artwork?: {
    id: string;
    title: string;
    thumbnail_url?: string | null;
  };
  buyer?: { id: string; username: string; email?: string };
  seller?: { id: string; username: string };
}

/** Extra columns GET /licenses/issued joins onto each license. */
export interface IssuedLicense extends License {
  order_number?: string | null;
  order_date?: string | null;
  unit_price_cents?: number | null;
  quantity?: number | null;
}

/**
 * Accepts the raw /licenses/issued body ({ issuedLicenses } or a bare array)
 * and returns License rows with the nested `artwork` / `buyer` objects the
 * pages read, built from the flat joined columns.
 */
export function normalizeIssuedLicenses(res: unknown): IssuedLicense[] {
  const rows: any[] = Array.isArray(res)
    ? res
    : ((res as any)?.issuedLicenses ?? (res as any)?.licenses ?? []);
  return rows.map((r) => ({
    ...r,
    unit_price_cents: r.unit_price_cents == null ? null : Number(r.unit_price_cents),
    artwork:
      r.artwork ??
      (r.artwork_id
        ? {
            id: r.artwork_id,
            title: r.artwork_title ?? 'Untitled artwork',
            thumbnail_url: r.artwork_thumbnail_url ?? null,
          }
        : undefined),
    buyer:
      r.buyer ?? (r.buyer_id ? { id: r.buyer_id, username: r.buyer_username ?? 'Unknown' } : undefined),
  }));
}

export interface RevokeLicenseRequest {
  id: string;
  reason?: string | undefined;
}

/**
 * Payload the frontend sends when initiating a license purchase
 */
export interface CreateLicenseCheckoutSessionRequest {
  artwork_id: string;
  pricing_tier_id: string;
}

/**
 * Response from /api/licenses/checkout-session
 */
export interface LicenseCheckoutSessionResponse {
  clientSecret: string; // paymentIntent.client_secret
  orderId: string;
  amount: number; // total in cents
  currency: string; // always 'usd'
  // optional extras you might return
  paymentIntentId?: string;
  metadata?: Record<string, any>;
}

export const licensesApi = createApi({
  reducerPath: 'licensesApi',

  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE_URL}/licenses`,
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as any)?.auth?.accessToken;
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    },
  }),

  tagTypes: [
    'MyLicenses',
    'License',
    'IssuedLicenses',
    'AllLicenses',
    // You could add 'PendingOrders' if you want to invalidate later
  ],

  endpoints: (builder) => ({
    // ── Buyer: My licenses ────────────────────────────────
    getMyLicenses: builder.query<License[], void>({
      query: () => '/me',
      // The API responds { licenses: [...] }; consumers expect the array.
      transformResponse: (res: { licenses?: License[] } | License[]) =>
        Array.isArray(res) ? res : (res?.licenses ?? []),
      providesTags: ['MyLicenses'],
    }),

    getLicense: builder.query<License, string>({
      query: (id) => `/${id}`,
      providesTags: (result, error, id) => [{ type: 'License', id }],
    }),

    // ── Seller: Issued licenses ───────────────────────────
    getIssuedLicenses: builder.query<IssuedLicense[], void>({
      query: () => '/issued',
      // The API responds { issuedLicenses: [...] } with flat joined columns.
      // Without unwrapping, every consumer called .map/.filter on an object
      // and the Licensing pages crashed ("licenses.map is not a function").
      transformResponse: (res: unknown) => normalizeIssuedLicenses(res),
      providesTags: ['IssuedLicenses'],
    }),

    revokeLicense: builder.mutation<License, RevokeLicenseRequest>({
      query: ({ id, reason }) => ({
        url: `/${id}/revoke`,
        method: 'PATCH',
        body: { reason },
      }),
      invalidatesTags: (result, error, { id }) => [
        'MyLicenses',
        'IssuedLicenses',
        'AllLicenses',
        { type: 'License', id },
      ],
    }),

    // ── Admin ─────────────────────────────────────────────
    getAllLicenses: builder.query<License[], void>({
      query: () => '/',
      providesTags: ['AllLicenses'],
    }),

    // ── NEW: Create Stripe checkout session / PaymentIntent ──
    createLicenseCheckoutSession: builder.mutation<
      LicenseCheckoutSessionResponse,
      CreateLicenseCheckoutSessionRequest
    >({
      query: (body) => ({
        url: '/checkout-session', // or '/checkout' — match your route
        method: 'POST',
        body,
      }),
      // Optional: invalidate tags if needed (e.g. pending orders)
      // invalidatesTags: ['MyLicenses'], // usually not needed here
    }),
  }),
});

export const {
  useGetMyLicensesQuery,
  useGetLicenseQuery,
  useGetIssuedLicensesQuery,
  useRevokeLicenseMutation,
  useGetAllLicensesQuery,

  // new hook
  useCreateLicenseCheckoutSessionMutation,

  // lazy versions if needed
  useLazyGetMyLicensesQuery,
  useLazyGetLicenseQuery,
} = licensesApi;

export default licensesApi;
