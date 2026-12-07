'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Eye, EyeOff } from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { setCredentials } from '@/services/api/features/authSlice';
import { resolvePostLoginRedirect } from '@/lib/auth/redirect';
import { API_BASE_URL } from '@/services';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z.string().min(8, { message: 'Password must be at least 8 characters.' }),
  rememberMe: z.boolean().optional(),
});

type FormValues = z.infer<typeof formSchema>;

function applyRememberMe(remember: boolean) {
  return setPersistence(
    firebaseAuth,
    remember ? browserLocalPersistence : browserSessionPersistence
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const redirectTo = searchParams.get('redirect') || '/';
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    // Checked by default: Firebase's default is to stay signed in, so an
    // untouched box keeps today's behaviour.
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  async function onSubmit(values: FormValues) {
    setIsLoading(true);
    try {
      // A1: "Remember me" used to do nothing. The session is restored from
      // Firebase (Providers.tsx onIdTokenChanged), so its persistence decides
      // whether the user is still signed in after closing the browser.
      await applyRememberMe(values.rememberMe ?? true);
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        values.email,
        values.password
      );

      const idToken = await credential.user.getIdToken();

      const syncRes = await fetch(`${API_BASE_URL}/auth/sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!syncRes.ok) throw new Error('Auth sync failed');

      const { user, isNewUser } = await syncRes.json();

      if (isNewUser || !user) {
        sessionStorage.setItem('pendingGoogleIdToken', idToken);
        router.push('/signup');
        return;
      }

      dispatch(setCredentials({ accessToken: idToken, user }));

      // Return the user to wherever a guard sent them from (e.g. the contest
      // submit CTA), falling back to home. Read at submit time to avoid the
      // useSearchParams() Suspense requirement.
      const from = new URLSearchParams(window.location.search).get('from');
      router.push(resolvePostLoginRedirect(from));
    } catch (err: any) {
      const message =
        err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password'
          ? 'Invalid email or password.'
          : err?.code === 'auth/user-not-found'
          ? 'No account found with this email.'
          : err?.code === 'auth/too-many-requests'
          ? 'Too many attempts. Please try again later.'
          : 'Something went wrong. Please try again.';

      form.setError('root', { type: 'manual', message });
    } finally {
      setIsLoading(false);
    }
  }

  async function onGoogleSignIn() {
    setIsGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const credential = await signInWithPopup(firebaseAuth, provider);
      // Applied after the popup: awaiting anything before signInWithPopup loses
      // the click gesture and Safari blocks the popup. setPersistence moves the
      // current session to the chosen storage.
      await applyRememberMe(form.getValues('rememberMe') ?? true);
      const idToken = await credential.user.getIdToken();

      const syncRes = await fetch(`${API_BASE_URL}/auth/sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!syncRes.ok) throw new Error('Auth sync failed');

      const { user, isNewUser } = await syncRes.json();

      if (isNewUser) {
        sessionStorage.setItem('pendingGoogleIdToken', idToken);
        router.push('/signup');
        return;
      }

      dispatch(setCredentials({ accessToken: idToken, user }));
      const from = new URLSearchParams(window.location.search).get('from');
      router.push(resolvePostLoginRedirect(from));
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        form.setError('root', { type: 'manual', message: 'Google sign-in failed. Please try again.' });
      }
    } finally {
      setIsGoogleLoading(false);
    }
  }

  return (
    <>

      <Link href="/" className="inline-block">
          <Image
            src="/house-backup.svg"
            alt="Return to Home"
            width={120}
            height={44}
            className="h-9 w-auto"
          />
        </Link>
      
      <h1 className="text-3xl font-bold mb-2">Sign in</h1>
      <p className="text-muted-foreground mb-8">Welcome back! Please enter your information.</p>
      <Link
        href="/"
        className="text-sm text-muted-foreground mb-1 hover:text-foreground transition-colors"
      >
        Home
      </Link>

      {form.formState.errors.root && (
        <div className="bg-destructive-subtle border border-destructive/30 text-destructive-strong px-4 py-3 rounded mb-6">
          {form.formState.errors.root.message}
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Your email address"
                    type="email"
                    autoComplete="email"
                    {...field}
                    className="h-12"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Your password"
                      autoComplete="current-password"
                      {...field}
                      className="h-12 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="flex items-center justify-between">
            <FormField
              control={form.control}
              name="rememberMe"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value ?? false}
                      onCheckedChange={field.onChange}
                      id="rememberMe"
                    />
                  </FormControl>
                  <FormLabel
                    htmlFor="rememberMe"
                    className="text-sm font-medium leading-none cursor-pointer select-none"
                  >
                    Remember me
                  </FormLabel>
                </FormItem>
              )}
            />
            <Link href="/forgot-password" className="text-sm text-primary hover:underline">
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            className="w-full h-12 bg-black hover:bg-foreground text-background"
            disabled={isLoading}
          >
            {isLoading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </Form>

      <div className="mt-6">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-background text-muted-foreground">or</span>
          </div>
        </div>

        <Button
          variant="outline"
          className="w-full mt-4 h-12 border-border"
          onClick={onGoogleSignIn}
          disabled={isLoading || isGoogleLoading}
          type="button"
        >
          <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          {isGoogleLoading ? 'Signing in...' : 'Continue with Google'}
        </Button>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Don&apos;t have an account yet?{' '}
        <Link href="/signup" className="text-primary hover:underline font-medium">
          Sign up
        </Link>
      </p>
    </>
  );
}
