import DOMPurify from 'isomorphic-dompurify';

// Kept apart from lib/utils/sanitize.ts on purpose: that file imports the app
// logger -> lib/config -> @vercel/edge-config and kysely, which must not end
// up in a page's browser bundle. This module only needs DOMPurify.

/**
 * Sanitize brand-written rich text (contest briefs and rules) for display.
 * Keeps formatting — headings, lists, links, emphasis — and strips scripts,
 * event handlers, iframes, forms and styles. Links open safely in a new tab.
 */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return '';
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'hr', 'b', 'i', 'em', 'strong', 'u', 's', 'span', 'a',
      'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'code',
    ],
    ALLOWED_ATTR: ['href', 'target', 'rel'],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/)/i,
  });
  // External links: new tab, no opener, no referrer leak.
  return clean.replace(/<a (?![^>]*rel=)/g, '<a rel="noopener noreferrer" target="_blank" ');
}
