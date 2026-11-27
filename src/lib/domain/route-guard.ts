import type { NavSection } from '../../types/kali';
import { isValidNavSection, parseNavSectionFromHash } from '../auth-helpers';

export type ShellRoute = NavSection | 'login';

export const PROTECTED_NAV_SECTIONS: readonly NavSection[] = [
  'profile',
  'notifications',
  'settings',
  'admin',
] as const;

export function isProtectedNavSection(route: ShellRoute | string | null | undefined): boolean {
  if (!route || route === 'login') return false;
  return (PROTECTED_NAV_SECTIONS as readonly string[]).includes(route);
}

/**
 * Parses either a URL hash (`#profile`, `#login`, `#/admin?tab=a`) or pathname (`/profile`, `/admin`, `/login`)
 * into a canonical ShellRoute without mutating NavSection / VALID_NAV_SECTIONS.
 */
export function parseShellRouteFromLocation(locationLike: {
  hash?: string | null;
  pathname?: string | null;
}): ShellRoute | null {
  const rawHash = (locationLike.hash ?? '').trim();
  if (rawHash) {
    const cleanedHash = rawHash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
    if (cleanedHash === 'login' || cleanedHash === 'signin') {
      return 'login';
    }
    const navFromHash = parseNavSectionFromHash(rawHash);
    if (navFromHash) return navFromHash;
  }

  const rawPath = (locationLike.pathname ?? '').trim();
  if (rawPath && rawPath !== '/') {
    const firstSegment = rawPath.replace(/^\/+/, '').split('/')[0]?.split('?')[0]?.trim().toLowerCase() ?? '';
    if (firstSegment === 'login' || firstSegment === 'signin') {
      return 'login';
    }
    if (isValidNavSection(firstSegment)) {
      return firstSegment;
    }
  }

  return null;
}

export interface GuardedRouteResolution {
  effectiveRoute: ShellRoute;
  shouldWaitForAuth: boolean;
  redirectedFrom: NavSection | null;
  blockedProtectedAccess: boolean;
}

/**
 * Enforces authentication requirements for protected routes across initial loads,
 * direct URLs, hash changes, and browser Back/Forward history navigation.
 */
export function resolveGuardedRoute(params: {
  requestedRoute: ShellRoute;
  isAuthenticated: boolean;
  authLoading: boolean;
}): GuardedRouteResolution {
  const { requestedRoute, isAuthenticated, authLoading } = params;

  if (isProtectedNavSection(requestedRoute)) {
    if (authLoading) {
      return {
        effectiveRoute: requestedRoute,
        shouldWaitForAuth: true,
        redirectedFrom: null,
        blockedProtectedAccess: false,
      };
    }
    if (!isAuthenticated) {
      return {
        effectiveRoute: 'login',
        shouldWaitForAuth: false,
        redirectedFrom: requestedRoute as NavSection,
        blockedProtectedAccess: true,
      };
    }
  }

  return {
    effectiveRoute: requestedRoute,
    shouldWaitForAuth: false,
    redirectedFrom: null,
    blockedProtectedAccess: false,
  };
}
