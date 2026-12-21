import helmet from "helmet";

/**
 * Security headers for every response.
 *
 * - The app can't be framed by other sites (clickjacking).
 * - No Referer is sent, so a family review link (`/review/<token>`) never leaks
 *   to another site through a click.
 * - In production a Content-Security-Policy limits scripts to our own files.
 *   Watermarked previews and proof PDFs are `data:` URLs, and fonts come from
 *   Google Fonts. Development skips the CSP because Vite injects inline scripts.
 */
export function securityHeaders(isProduction: boolean) {
  return helmet({
    contentSecurityPolicy: isProduction
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "blob:"],
            frameSrc: ["'self'", "data:"],
            connectSrc: ["'self'"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'none'"],
            upgradeInsecureRequests: [],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "no-referrer" },
    frameguard: { action: "deny" },
    strictTransportSecurity: isProduction ? { maxAge: 15552000, includeSubDomains: true } : false,
  });
}
