'use client';

// /settings?addresses (was /marketplace/addresses).
//   ?addresses=new   opens the "new address" form
//   ?addresses=<id>  opens that address for editing
// so checkout and other pages can link straight to the form.

import { useRouter } from 'next/navigation';
import { Pencil, Plus, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { AddressForm, AddressSummary } from '@/components/marketplace/address-form';
import { RequireAuth } from '@/components/marketplace/require-auth';
import {
  getApiErrorMessage,
  useDeleteAddressMutation,
  useGetAddressesQuery,
} from '@/services/api/marketplaceApi';
import { settingsHref } from '@/lib/settings-url';

export default function AddressesSection({ value }: { value: string | null }) {
  return (
    <RequireAuth message="Sign in to manage your addresses.">
      <AddressBook value={value} />
    </RequireAuth>
  );
}

function AddressBook({ value }: { value: string | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const { data: addresses, isLoading } = useGetAddressesQuery();
  const [remove] = useDeleteAddressMutation();

  // The open form lives in the URL, so it survives a refresh and can be linked to.
  const open = (v: string | null) => router.replace(settingsHref('addresses', v), { scroll: false });
  const editing = value === 'new' ? 'new' : (addresses?.find((a) => a.id === value) ?? null);

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => open('new')}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> New address
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : addresses && addresses.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <div key={a.id} className="flex flex-col justify-between gap-4 rounded-lg border p-5">
              <div className="space-y-2">
                {a.is_default && <Badge variant="secondary">Default</Badge>}
                <AddressSummary address={a} />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => open(a.id)}>
                  <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive-strong"
                  onClick={() =>
                    remove(a.id)
                      .unwrap()
                      .then(() => toast({ title: 'Address removed' }))
                      .catch((err) =>
                        toast({
                          title: "Couldn't remove address",
                          description: getApiErrorMessage(err),
                          variant: 'destructive',
                        })
                      )
                  }
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="text-muted-foreground">No saved addresses yet. Add one to check out faster.</p>
          <Button variant="outline" onClick={() => open('new')}>
            Add an address
          </Button>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(isOpen) => !isOpen && open(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'New address' : 'Edit address'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <AddressForm
              address={editing === 'new' ? undefined : editing}
              onSaved={() => open(null)}
              onCancel={() => open(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
