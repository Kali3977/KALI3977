import type { NextFunction, Request, Response } from 'express';

export interface SecurityHeaderOptions {
  isProduction: boolean;
  authDomain?: string;
  standaloneFrameguard?: boolean;
}

export function isVerifiedHttpsRequest(req: Pick<Request, 'secure' | 'headers' | 'hostname'>): boolean {
  const host = (req.hostname || String(req.headers.host || '')).toLowerCase();
  if (host === 'localhost' || host.startsWith('localhost:') || host === '127.0.0.1' || host.startsWith('127.0.0.1:')) {
    return false;
  }
  if (req.secure) return true;
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protoValue = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  return typeof protoValue === 'string' && protoValue.split(',')[0]?.trim().toLowerCase() === 'https';
}

export function isSourceMapRequest(reqPath: string): boolean {
  const cleanPath = reqPath.split('?')[0]?.trim().toLowerCase() || '';
  return cleanPath.endsWith('.map');
}

export function buildContentSecurityPolicy(opts: {
  isProduction: boolean;
  isHttps: boolean;
  authDomain?: string;
  standaloneFrameguard?: boolean;
  isFirebaseAuthProxy?: boolean;
}): string {
  const authDomainOrigin =
    opts.authDomain && /^[a-z0-9.-]+$/i.test(opts.authDomain) ? `https://${opts.authDomain}` : '';

  const scriptSrc = [
    "'self'",
    // Vite + @vitejs/plugin-react injects an inline preamble during development only;
    // Firebase's own /__/auth/handler and /__/auth/iframe pages use nonce="firebase-auth-helper".
    ...(opts.isFirebaseAuthProxy
      ? ["'nonce-firebase-auth-helper'", "'unsafe-inline'"]
      : opts.isProduction
        ? []
        : ["'unsafe-inline'"]),
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://www.gstatic.com',
  ].join(' ');

  const connectSrc = [
    "'self'",
    'ws:',
    'wss:',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'https://*.firebaseapp.com',
    ...(authDomainOrigin ? [authDomainOrigin] : []),
  ].join(' ');

  const frameSrc = [
    "'self'",
    'https://accounts.google.com',
    'https://*.firebaseapp.com',
    ...(authDomainOrigin ? [authDomainOrigin] : []),
  ].join(' ');

  const frameAncestors = opts.standaloneFrameguard
    ? "'self'"
    : "'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app";

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    `frame-ancestors ${frameAncestors}`,
    "form-action 'self' https://accounts.google.com",
  ];

  if (opts.isProduction && opts.isHttps) {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

export function createSecurityHeadersMiddleware(opts: SecurityHeaderOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const isHttps = isVerifiedHttpsRequest(req);
    const isFirebaseAuthProxy =
      req.path.startsWith('/__/auth/') || req.path.startsWith('/__/firebase/');

    res.setHeader(
      'Content-Security-Policy',
      buildContentSecurityPolicy({
        isProduction: opts.isProduction,
        isHttps,
        authDomain: opts.authDomain,
        standaloneFrameguard: opts.standaloneFrameguard,
        isFirebaseAuthProxy,
      }),
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    );

    if (opts.standaloneFrameguard) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }

    // HSTS must only be sent on verified HTTPS production traffic (never HTTP/localhost)
    if (opts.isProduction && isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    } else {
      res.removeHeader('Strict-Transport-Security');
    }

    next();
  };
}
