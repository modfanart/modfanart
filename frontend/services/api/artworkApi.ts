// src/services/api/artworkApi.ts
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '..';

// ────────────────────────────────────────────────
// Types — aligned with real API response
// ────────────────────────────────────────────────

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  description: string | null;
  icon_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
export interface ArtworkPricingTier {
  id: string;
  artwork_id: string;
  license_type: 'personal' | 'commercial' | 'exclusive'; // adjust enum as needed
  price_usd_cents: number;
  is_active: boolean;
  created_at: string;
}
/**
 * Full artwork — returned by /artwork/:id
 */
export interface Artwork {
  id: string;
  creator_id: string;

  title: string;
  description: string | null;

  file_url: string;
  thumbnail_url: string | null;
  source_file_url: string | null;

  status: 'draft' | 'published' | 'archived' | 'moderation_pending' | 'rejected';
  moderation_status: string;
  moderation_notes: string | null;
  moderated_by: string | null;
  moderated_at: string | null;

  views_count: number;
  favorites_count: number;

  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  pricing_tiers?: ArtworkPricingTier[];
  categories?: Category[];
  // Content-page fields from GET /artwork/:id. status / moderation_status are
  // only sent to the creator and admins.
  creator?: { id: string; username: string | null; avatar_url: string | null } | null;
  provenance?: Array<{
    contest_id: string;
    contest_slug: string | null;
    contest_title: string;
    entry_status: string;
    rank: number | null;
    brand_id: string | null;
    brand_name: string | null;
    brand_slug: string | null;
    brand_logo: string | null;
  }>;
  is_owner?: boolean;
}
/**
 * Lightweight artwork — returned by /artworks and /artworks/me
 */
export interface ArtworkListItem {
  id: string;
  title: string;
  description: string | null;
  file_url: string; // ← added (used for fallback image)
  thumbnail_url: string | null;
  source_file_url: string | null; // ← optional, but returned
  status: 'draft' | 'published' | 'archived' | 'moderation_pending' | 'rejected';
  moderation_status?: string; // ← optional, but useful
  views_count: number;
  favorites_count: number;
  creator_id: string;
  created_at: string;
  updated_at?: string; // ← optional
  /** Public listing (GET /artwork) joins the creator. Never includes email. */
  creator?: { id: string; username: string | null; avatar_url: string | null } | null;
}

export interface ArtworkListResponse {
  artworks: ArtworkListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

interface ApiSuccessResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
}

// ────────────────────────────────────────────────
// API
// ────────────────────────────────────────────────

const artworkApi = createApi({
  reducerPath: 'artworkApi',

  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE_URL}`,
    credentials: 'include',
    prepareHeaders: (headers, { getState }) => {
      const token =
        (getState() as any)?.auth?.token ||
        (getState() as any)?.auth?.accessToken ||
        (getState() as any)?.session?.accessToken;

      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      return headers;
    },
  }),

  tagTypes: ['Artwork', 'ArtworkList', 'MyArtworks', 'ArtworkCategories', 'Categories'],

  endpoints: (builder) => ({
    // ────────────────────────────────────────────────
    // Public
    // ────────────────────────────────────────────────

    getArtworks: builder.query<
      ArtworkListResponse,
      {
        page?: number | undefined;
        limit?: number | undefined;
        status?: string | undefined;
        category?: string | undefined;
        /** newest (default) or popular (favourites, then views) */
        sort?: 'newest' | 'popular' | undefined;
        /** only artworks created in the last N days */
        since_days?: number | undefined;
        /** brand id or slug */
        brand?: string | undefined;
        /** creator (user) id — "More from this artist" */
        creator?: string | undefined;
        /** tag slug or name */
        tag?: string | undefined;
        search?: string | undefined;
      } | void
    >({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};

        if (params?.page) queryParams['page'] = params.page;
        if (params?.limit) queryParams['limit'] = params.limit;
        if (params?.status) queryParams['status'] = params.status;
        if (params?.category) queryParams['category'] = params.category;
        if (params?.sort) queryParams['sort'] = params.sort;
        if (params?.since_days) queryParams['since_days'] = params.since_days;
        if (params?.brand) queryParams['brand'] = params.brand;
        if (params?.creator) queryParams['creator'] = params.creator;
        if (params?.tag) queryParams['tag'] = params.tag;
        if (params?.search) queryParams['search'] = params.search;

        return {
          url: '/artwork',
          ...(Object.keys(queryParams).length > 0 && { params: queryParams }),
        };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.artworks.map((a) => ({ type: 'Artwork' as const, id: a.id })),
              { type: 'ArtworkList', id: 'LIST' },
            ]
          : [{ type: 'ArtworkList', id: 'LIST' }],
    }),

    getArtwork: builder.query<Artwork, string>({
      query: (id) => `/artwork/${id}`,
      providesTags: (result, error, id) => [{ type: 'Artwork', id }],
    }),
    // ────────────────────────────────────────────────
    // Public - Artworks by creator
    // ────────────────────────────────────────────────
    getArtworksByCreator: builder.query<
      ArtworkListResponse,
      {
        creatorId: string;
        page?: number;
        limit?: number;
        search?: string;
        sort?: 'newest' | 'popular' | undefined;
      }
    >({
      query: ({ creatorId, page, limit, search, sort }) => {
        // Use a literal union type instead of broad Record<string, ...>
        const params: Partial<{
          page: number;
          limit: number;
          search: string;
          sort: 'newest' | 'popular';
        }> = {};

        if (page != null) params.page = page;
        if (limit != null) params.limit = limit;
        if (search?.trim()) params.search = search.trim();
        if (sort) params.sort = sort;

        const base = {
          url: `/by-creator/${creatorId}`,
        };

        return Object.keys(params).length > 0 ? { ...base, params } : base;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.artworks.map((a) => ({ type: 'Artwork' as const, id: a.id })),
              { type: 'ArtworkList', id: 'BY_CREATOR' },
            ]
          : [{ type: 'ArtworkList', id: 'BY_CREATOR' }],
    }),
    // ────────────────────────────────────────────────
    // Authenticated
    // ────────────────────────────────────────────────

    createArtwork: builder.mutation<ApiSuccessResponse<Artwork>, FormData>({
      query: (formData) => ({
        url: '/artwork',
        method: 'POST',
        body: formData,
      }),
      invalidatesTags: [
        { type: 'ArtworkList', id: 'LIST' },
        { type: 'MyArtworks', id: 'LIST' },
      ],
    }),

    getMyArtworks: builder.query<
      ArtworkListResponse,
      { status?: string; page?: number; limit?: number } | void
    >({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};

        if (params?.status) queryParams['status'] = params.status;
        if (params?.page) queryParams['page'] = params.page;
        if (params?.limit) queryParams['limit'] = params.limit;

        return {
          url: '/artwork/me',
          ...(Object.keys(queryParams).length > 0 && { params: queryParams }),
        };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.artworks.map((a) => ({ type: 'Artwork' as const, id: a.id })),
              { type: 'MyArtworks', id: 'LIST' },
            ]
          : [{ type: 'MyArtworks', id: 'LIST' }],
    }),

    publishArtwork: builder.mutation<ApiSuccessResponse<{ artwork: Artwork }>, string>({
      query: (id) => ({
        url: `/artwork/${id}/publish`,
        method: 'PATCH',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Artwork', id },
        { type: 'ArtworkList', id: 'LIST' },
        { type: 'MyArtworks', id: 'LIST' },
      ],
    }),

    deleteArtwork: builder.mutation<ApiSuccessResponse, string>({
      query: (id) => ({
        url: `/artwork/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Artwork', id },
        { type: 'ArtworkList', id: 'LIST' },
        { type: 'MyArtworks', id: 'LIST' },
      ],
    }),

    // ────────────────────────────────────────────────
    // Categories
    // ────────────────────────────────────────────────

    // in artworkApi.ts
    getArtworkCategories: builder.query<Category[], string>({
      query: (artworkId) => `/artwork/${artworkId}/categories`,
      transformResponse: (response: { categories: Category[] }) => response.categories ?? [],
      providesTags: (result, error, artworkId) => [
        { type: 'ArtworkCategories', id: artworkId },
        { type: 'Artwork', id: artworkId },
      ],
    }),
    addCategoryToArtwork: builder.mutation<
      ApiSuccessResponse<{ category: Category }>,
      { artworkId: string; categoryId: string }
    >({
      query: ({ artworkId, categoryId }) => ({
        url: `/artwork/${artworkId}/categories`,
        method: 'POST',
        body: { categoryId },
      }),
      invalidatesTags: (result, error, { artworkId }) => [
        { type: 'ArtworkCategories', id: artworkId },
        { type: 'Artwork', id: artworkId },
      ],
    }),

    removeCategoryFromArtwork: builder.mutation<
      ApiSuccessResponse,
      { artworkId: string; categoryId: string }
    >({
      query: ({ artworkId, categoryId }) => ({
        url: `/artwork/${artworkId}/categories/${categoryId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { artworkId }) => [
        { type: 'ArtworkCategories', id: artworkId },
        { type: 'Artwork', id: artworkId },
      ],
    }),

    // ────────────────────────────────────────────────
    // Utility
    // ────────────────────────────────────────────────

    getAllCategories: builder.query<Category[], { parentId?: string; activeOnly?: boolean } | void>(
      {
        query: (filters) => {
          const queryParams: Record<string, string> = {};

          if (filters?.parentId) queryParams['parent_id'] = filters.parentId;
          if (filters?.activeOnly) queryParams['active'] = 'true';

          return {
            url: '/categories',
            ...(Object.keys(queryParams).length > 0 && { params: queryParams }),
          };
        },
        providesTags: ['Categories'],
      }
    ),
  }),
});

// ────────────────────────────────────────────────
// Hooks
// ────────────────────────────────────────────────

export const {
  useGetArtworksQuery,
  useGetArtworkQuery,
  useCreateArtworkMutation,
  useGetMyArtworksQuery,
  useLazyGetMyArtworksQuery,
  usePublishArtworkMutation,
  useGetArtworksByCreatorQuery,
  useLazyGetArtworksByCreatorQuery,

  useDeleteArtworkMutation,
  useGetArtworkCategoriesQuery,
  useAddCategoryToArtworkMutation,
  useRemoveCategoryFromArtworkMutation,
  useGetAllCategoriesQuery,
  useLazyGetAllCategoriesQuery,
} = artworkApi;

export default artworkApi;
