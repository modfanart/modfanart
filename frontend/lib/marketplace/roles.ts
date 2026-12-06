// Role helpers shared by the marketplace dashboards. Backend role names are
// upper-case (ARTIST, BRAND_OWNER, ADMIN…); the rest of the frontend
// lower-cases them.
export const ADMIN_ROLES = ['admin', 'super_admin', 'superadmin', 'developer'];
// Every brand-side role. Was only manager/owner here (and in the sidebar,
// header and brand overview guard) while lib/dashboard-routes.ts, the auth
// context and the API also treat BRAND_EDITOR / BRAND_MEMBER as brand
// accounts - so editors and members landed on /dashboard, were bounced to
// "/", got an empty sidebar, and were asked to apply as individual sellers.
export const BRAND_ROLES = ['brand_owner', 'brand_manager', 'brand_editor', 'brand_member'];

// Roles the merch API lets sell under a brand (BrandManager.hasAccess with
// ['owner', 'manager'] in backend/src/modules/merch/merch.service.js).
export const BRAND_STORE_ROLES = ['brand_owner', 'brand_manager'];

export function normalizeRole(name?: string | null): string {
  return (name || '').toLowerCase();
}

export function isAdminRole(name?: string | null): boolean {
  return ADMIN_ROLES.includes(normalizeRole(name));
}

export function isBrandRole(name?: string | null): boolean {
  return BRAND_ROLES.includes(normalizeRole(name));
}

export function canManageBrandStore(name?: string | null): boolean {
  return BRAND_STORE_ROLES.includes(normalizeRole(name));
}
