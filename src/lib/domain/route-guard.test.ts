import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProtectedNavSection,
  parseShellRouteFromLocation,
  resolveGuardedRoute,
} from './route-guard';

test('identifies protected routes accurately and leaves public sections accessible', () => {
  assert.equal(isProtectedNavSection('profile'), true);
  assert.equal(isProtectedNavSection('notifications'), true);
  assert.equal(isProtectedNavSection('settings'), true);
  assert.equal(isProtectedNavSection('admin'), true);

  assert.equal(isProtectedNavSection('home'), false);
  assert.equal(isProtectedNavSection('tournaments'), false);
  assert.equal(isProtectedNavSection('login'), false);
  assert.equal(isProtectedNavSection('academy'), false);
});

test('parses hash and direct pathname URLs for login and protected sections', () => {
  assert.equal(parseShellRouteFromLocation({ hash: '#login', pathname: '/' }), 'login');
  assert.equal(parseShellRouteFromLocation({ hash: '', pathname: '/login' }), 'login');
  assert.equal(parseShellRouteFromLocation({ hash: '', pathname: '/admin' }), 'admin');
  assert.equal(parseShellRouteFromLocation({ hash: '#profile', pathname: '/' }), 'profile');
  assert.equal(parseShellRouteFromLocation({ hash: '#/settings?tab=mfa', pathname: '/' }), 'settings');
  assert.equal(parseShellRouteFromLocation({ hash: '', pathname: '/' }), null);
});

test('blocks logged-out access to protected routes and redirects to login', () => {
  const adminGuest = resolveGuardedRoute({
    requestedRoute: 'admin',
    isAuthenticated: false,
    authLoading: false,
  });
  assert.equal(adminGuest.effectiveRoute, 'login');
  assert.equal(adminGuest.blockedProtectedAccess, true);
  assert.equal(adminGuest.redirectedFrom, 'admin');

  const profileLoading = resolveGuardedRoute({
    requestedRoute: 'profile',
    isAuthenticated: false,
    authLoading: true,
  });
  assert.equal(profileLoading.shouldWaitForAuth, true);
  assert.equal(profileLoading.blockedProtectedAccess, false);

  const profileAuthed = resolveGuardedRoute({
    requestedRoute: 'profile',
    isAuthenticated: true,
    authLoading: false,
  });
  assert.equal(profileAuthed.effectiveRoute, 'profile');
  assert.equal(profileAuthed.blockedProtectedAccess, false);
  assert.equal(profileAuthed.redirectedFrom, null);
});
