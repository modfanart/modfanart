import { settingsHref } from '@/lib/settings-url';
import { redirect } from 'next/navigation';

export default function LegacyCheckoutSuccessPage() {
  redirect(settingsHref('orders'));
}
