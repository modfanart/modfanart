// src/services/api/favoritesApi.ts
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '..';

/**
 * Minimal artwork shape aligned with ArtworkRow
 * (only fields typically needed for favorites list UI)
 */
export interface ArtworkBasic {
  id: string;
  title: string;
  description?: string | null;
  file_url: string;
  thumbnail_url?: string | null;
  status: 'draft' | 'published' | 'archived' | 'moderation_pending' | 'rejected';
  views_count: number;
  favorites_count: number;
  created_at: string;
  updated_at: string;
  creator: {
    id: string;
    username: string;
    avatar_url?: string | null;
  };
}

export interface FavoriteToggleResponse {
  success: boolean;
  isFavorited: boolean;
  message?: string;
  /** Count after the toggle, so the page can update without a refetch. */
  favorites_count?: number | null;
}

export const favoritesApi = createApi({
  reducerPath: 'favoritesApi',
  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE_URL}`,
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as any)?.auth?.accessToken;
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ['FavoriteArtworks', 'Artwork'],

  endpoints: (builder) => ({
    // POST /artworks/:artworkId/favorite → toggle favorite
    toggleFavorite: builder.mutation<FavoriteToggleResponse, string>({
      query: (artworkId) => ({
        url: `/artworks/${artworkId}/favorite`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, artworkId) => [
        'FavoriteArtworks',
        { type: 'Artwork', id: artworkId },
      ],
    }),

    // GET /me/favorites/artworks → list of favorited artworks
    // Mounted under /artworks (backend index.js); responds { artworks }.
    getMyFavoriteArtworks: builder.query<ArtworkBasic[], void>({
      query: () => '/artworks/me/favorites/artworks',
      transformResponse: (r: { artworks?: ArtworkBasic[] } | ArtworkBasic[]) =>
        Array.isArray(r) ? r : (r?.artworks ?? []),
      providesTags: ['FavoriteArtworks'],
    }),

    // GET /artworks/:artworkId/favorite → favorite status (boolean)
    isArtworkFavorited: builder.query<boolean, string>({
      query: (artworkId) => `/artworks/${artworkId}/favorite`,
      transformResponse: (r: { isFavorited?: boolean } | boolean) =>
        typeof r === 'boolean' ? r : !!r?.isFavorited,
      providesTags: (result, error, artworkId) => [{ type: 'Artwork', id: artworkId }],
    }),
  }),
});

export const {
  useToggleFavoriteMutation,
  useGetMyFavoriteArtworksQuery,
  useLazyGetMyFavoriteArtworksQuery,
  useIsArtworkFavoritedQuery,
} = favoritesApi;

export default favoritesApi;
