import { Logo } from '@/components/brand/logo';
import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="border-t bg-background py-6">
      <div className="container flex flex-col items-center justify-between gap-4 md:flex-row">
        <div className="flex flex-col items-center gap-4 md:flex-row md:gap-2">
          <Logo variant="mark" className="h-8 w-auto" />
          <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
            &copy; {new Date().getFullYear()} MOD Platform. All rights reserved.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-4 gap-y-2">
          <Link
            href="/legal/terms-and-service"
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            Terms
          </Link>
          <Link
            href="/legal/privacy-policy"
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            Privacy
          </Link>
          <Link
            href="/legal/submission-terms"
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            Submission Terms
          </Link>
          <Link
            href="/contact"
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            Contact Us
          </Link>
          <Link
            href="/resources/guidelines"
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            Brand Guidelines
          </Link>
        </nav>
      </div>
    </footer>
  );
}
