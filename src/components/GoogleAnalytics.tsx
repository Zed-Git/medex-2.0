"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

/** Their URLs carry the secret report token, which must not reach Google. */
const PRIVATE_PATHS = ["/success", "/pay"];

/**
 * Google Analytics 4 — učitava gtag.js samo kad je NEXT_PUBLIC_GA_MEASUREMENT_ID setovan.
 * U development-u automatski nema GA (env nije setovan lokalno).
 * Postavi NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX u Vercel → Settings → Environment Variables (Production).
 */
export default function GoogleAnalytics() {
  const pathname = usePathname();
  if (!GA_ID || PRIVATE_PATHS.includes(pathname)) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_ID}', {
            page_path: window.location.pathname,
            anonymize_ip: true,
            cookie_flags: 'SameSite=None;Secure'
          });
        `}
      </Script>
    </>
  );
}
