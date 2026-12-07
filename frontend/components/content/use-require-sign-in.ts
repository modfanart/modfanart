'use client';

import { usePathname, useRouter } from 'next/navigation';

import { loginWithReturnTo } from '@/lib/auth/redirect';
import { useAuth } from '@/store/AuthContext';

/** Run `action` if signed in; otherwise go to login and come back here. */
export function useRequireSignIn() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  return (action: () => void) => {
    if (!user) {
      router.push(loginWithReturnTo(pathname));
      return;
    }
    action();
  };
}
