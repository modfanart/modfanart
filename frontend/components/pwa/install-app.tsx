'use client';

import { Download } from 'lucide-react';

import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { usePwaInstall } from './use-pwa-install';

/** Shared click handler: real prompt where supported, instructions on iOS. */
function useInstallAction() {
  const { canInstall, mode, install } = usePwaInstall();
  const run = async () => {
    if (mode === 'ios') {
      toast({
        title: 'Add MOD to your Home Screen',
        description: 'Tap the Share button in Safari, then "Add to Home Screen".',
        duration: 15000,
      });
      return;
    }
    if (await install()) toast({ title: 'MOD installed', description: 'Find it on your home screen.' });
  };
  return { canInstall, run };
}

/** Item for the account dropdowns. Renders nothing when install isn't possible. */
export function InstallAppMenuItem() {
  const { canInstall, run } = useInstallAction();
  if (!canInstall) return null;
  return (
    <DropdownMenuItem onClick={run} className="flex items-center gap-2">
      <Download className="h-4 w-4" aria-hidden="true" />
      Install the MOD app
    </DropdownMenuItem>
  );
}

/** Full-width button for the mobile menu sheet. */
export function InstallAppButton() {
  const { canInstall, run } = useInstallAction();
  if (!canInstall) return null;
  return (
    <Button variant="ghost" className="w-full justify-start gap-2" onClick={run}>
      <Download className="h-4 w-4" aria-hidden="true" />
      Install the MOD app
    </Button>
  );
}
