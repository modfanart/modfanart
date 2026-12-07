'use client';

import DashboardContent from './DashboardContent';

// Role checks happen once, in RoleView. The RoleGuard that used to wrap this
// only allowed BRAND_MANAGER / BRAND_OWNER, so BRAND_EDITOR and BRAND_MEMBER
// accounts (which RoleView, the sidebar route guard and the API all treat as
// brand accounts) were redirected from /dashboard to the home page.
export default function BrandDashboard() {
  return <DashboardContent />;
}
