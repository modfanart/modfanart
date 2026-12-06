import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Mona_Sans as FontSans } from 'next/font/google';
import { Toaster } from '@/components/ui/toaster';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import { RegisterServiceWorker } from '@/components/pwa/register-sw';
import { cn } from '@/lib/utils';
import '@/styles/globals.css';
import { ThemeProvider } from '@/components/layouts/theme-provider';
import { DevToolsWrapper } from '@/components/dev/dev-tools-wrapper';
import { Providers } from '@/store/Providers';
import { AuthProvider } from '@/store/AuthContext';
import { LayoutWrapper } from '@/components/layouts/layout-wrapper';
const fontSans = FontSans({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.modfanofficial.com'),
  title: {
    default: 'MOD Platform | Fan Art Submission & Licensing',
    template: '%s | MOD',
  },
  description:
    'AI-powered fan art submission and licensing platform for brands, creators, and artists',
  applicationName: 'MOD',
  // Installed-app behaviour on iOS (manifest.ts covers Android/desktop).
  // Icons come from app/icon.png, app/apple-icon.png and app/favicon.ico.
  appleWebApp: {
    capable: true,
    title: 'MOD',
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#9747ff', // brand purple, = --primary
  width: 'device-width',
  initialScale: 1,
  // Lets the layout extend under the iPhone notch/home bar; the mobile bottom
  // nav pads itself with env(safe-area-inset-bottom).
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={cn(
          'min-h-screen flex flex-col bg-background font-sans antialiased',
          fontSans.variable
        )}
      >
        <Providers>
          <AuthProvider>
            <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
              <DevToolsWrapper showDebugTools={process.env.NODE_ENV === 'development'}>
                <ConfirmProvider>
                  <LayoutWrapper>{children}</LayoutWrapper>
                </ConfirmProvider>

                <Toaster />
                <RegisterServiceWorker />
              </DevToolsWrapper>
            </ThemeProvider>
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
