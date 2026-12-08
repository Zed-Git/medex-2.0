/**
 * [DODATO — note.txt SEO] robots.txt generisan od strane Next-a na /robots.txt
 * Objašnjenje za početnika: pretraživači prvo provere šta SME da indeksiraju.
 * Admin i API rute ne ulaze u javni indeks.
 */
import type { MetadataRoute } from 'next';

const SITE_URL = 'https://www.medexnews.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/admin/',
        '/admin-zdravko',
        '/admin-zdravko/',
        '/api/',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
