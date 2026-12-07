import { Suspense } from 'react';
import VerifyEmailContent from '@/components/users/verify-account-content';
import { PageLoader } from '@/components/ui/page-loader';
export default function Page() {
  return (
    <Suspense fallback={<PageLoader />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
