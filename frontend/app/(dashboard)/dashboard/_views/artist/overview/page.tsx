'use client';

import DashboardContent from './DashboardContent';

// Role checks happen once, in RoleView (app/(dashboard)/dashboard/_views/role-view.tsx),
// which normalises role names. The RoleGuard that used to wrap this compared
// the raw name case-sensitively against 'ARTIST', so an account whose role
// came back as 'Artist' (the API's fallback label) was bounced to "/".
export default function ArtistDashboardPage() {
  return <DashboardContent />;
}
