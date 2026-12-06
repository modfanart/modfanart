import type { Metadata } from 'next';

import { BrandPageView } from '@/components/brands/brand-page-view';
import { getPublicBrand } from '@/lib/seo/profiles.server';
import { SITE_NAME, absoluteUrl, jsonLd, metaDescription, safeUrl } from '@/lib/seo/site';
import { brandHref } from '@/lib/links';
import type { Brand } from '@/services/api/brands';

// /brand/<slug> - server-rendered so search engines and link previews get the
// brand's real title, description, image and structured data. The page used
// to be a client component: every brand shared the site's generic title and
// crawlers that don't run JavaScript saw an empty skeleton.

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await getPublicBrand(slug);
  if (r.status !== 'ok') {
    // Missing, or not public (pending / suspended). Managers can still open
    // their own through the client; keep it out of search results either way.
    return { title: 'Brand not found', robots: { index: false, follow: true } };
  }
  const b = r.data;
  const url = absoluteUrl(brandHref(b));
  const stats = b.stats;
  const facts = [
    stats?.open_contests_count ? `${stats.open_contests_count} open fan art contest${stats.open_contests_count === 1 ? '' : 's'}` : null,
    stats?.licensed_winners_count ? `${stats.licensed_winners_count} licensed fan designs` : null,
    b.followers_count ? `${b.followers_count.toLocaleString('en')} followers` : null,
  ].filter(Boolean);
  const description = metaDescription(
    b.description
      ? `${b.description} ${facts.length ? `· ${facts.join(' · ')}` : ''}`
      : `Official ${b.name} fan art contests, licensed fan designs and merch on MOD.${facts.length ? ` ${facts.join(' · ')}.` : ''}`
  );
  const title = `${b.name} Official Fan Art Contests & Licensed Designs`;
  const image = safeUrl(b.banner_url) || safeUrl(b.logo_url);

  return {
    // Root layout's template appends " | MOD".
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      url,
      siteName: SITE_NAME,
      title: `${b.name} on ${SITE_NAME}`,
      description,
      ...(image ? { images: [{ url: image, alt: b.name }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: `${b.name} on ${SITE_NAME}`,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const r = await getPublicBrand(slug);
  const brand = r.status === 'ok' ? r.data : null;

  return (
    <>
      {brand && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: jsonLd(brandJsonLd(brand)) }}
        />
      )}
      <BrandPageView slug={slug} initialBrand={brand} />
    </>
  );
}

function brandJsonLd(b: Brand) {
  const url = absoluteUrl(brandHref(b));
  const sameAs = [safeUrl(b.website), ...Object.values(b.social_links ?? {}).map(safeUrl)].filter(
    (u): u is string => !!u
  );
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${url}#organization`,
        name: b.name,
        url,
        ...(safeUrl(b.logo_url) ? { logo: safeUrl(b.logo_url) } : {}),
        ...(b.description ? { description: metaDescription(b.description, 300) } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        ...(b.followers_count
          ? {
              interactionStatistic: {
                '@type': 'InteractionCounter',
                interactionType: 'https://schema.org/FollowAction',
                userInteractionCount: b.followers_count,
              },
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Explore', item: absoluteUrl('/explore') },
          { '@type': 'ListItem', position: 2, name: 'Brands', item: absoluteUrl('/explore/brands') },
          { '@type': 'ListItem', position: 3, name: b.name, item: url },
        ],
      },
    ],
  };
}
