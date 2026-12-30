// Vercel Routing Middleware: /tools/atar-calculator opens the visitor's own state, from the IP location Vercel adds.
// Anywhere else (or no location) the page loads and src/main.tsx guesses from the time zone.
// /tools/topics… loads unchanged, with a `curriculum` cookie naming the visitor's state curriculum when the location is
// in Australia; src/learn/order.ts reads it to order the topics.
import { geolocation, next } from '@vercel/functions';

export const config = { matcher: ['/tools/atar-calculator', '/tools/atar-calculator/', '/tools/topics', '/tools/topics/:path*'] };

// ISO 3166-2 subdivision of AU → calculator slug (also the curriculum id of orders.ts). NT students use the SACE calculator.
const SLUGS: Record<string, string> = { NSW: 'nsw', VIC: 'vic', QLD: 'qld', SA: 'sa', NT: 'sa', WA: 'wa', TAS: 'tas', ACT: 'act' };

export default function middleware(request: Request) {
  // `countryRegion` is the visitor's state; `region` is the Vercel edge region that served the request.
  const { country, countryRegion } = geolocation(request);
  const slug = country === 'AU' && countryRegion ? SLUGS[countryRegion] : undefined;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/tools/topics')) {
    // next({ headers }) continues to the page and adds these headers to its response (@vercel/functions middleware.d.ts).
    return slug ? next({ headers: { 'Set-Cookie': `curriculum=${slug}; Path=/; Max-Age=2592000; SameSite=Lax` } }) : next();
  }
  if (!slug) return next();
  url.pathname = `/tools/atar-calculator/${slug}`;
  return Response.redirect(url, 307);
}
