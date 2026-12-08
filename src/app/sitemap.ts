/**
 * [DODATO — note.txt SEO] XML sitemap na /sitemap.xml — lista URL-ova koje želimo u indeksu.
 * Statične rute ručno; /analysis/* iz FEATURED_ANALYSES (fallback slugovi; CMS može imati iste slugove).
 */
import type { MetadataRoute } from 'next';
import { FEATURED_ANALYSES } from '@/lib/featured-analyses';

const SITE_URL = 'https://www.medexnews.com';

const STATIC_PATHS: string[] = [
  '/',
  '/about',
  '/contact',
  '/notice-to-readers',
  '/request-analysis',
  '/terms-and-conditions',
  '/terms-of-payment',
  '/user-agreement',
];

/** /pay i /success imaju noindex — ne ulaze u sitemap (konzistentno sa meta robots). */

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));

  const analysisEntries: MetadataRoute.Sitemap = FEATURED_ANALYSES.map((a) => ({
    url: `${SITE_URL}/analysis/${a.slug}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }));

  return [...staticEntries, ...analysisEntries];
}
