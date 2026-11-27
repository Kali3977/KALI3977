import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_PLATFORM_DEFAULTS,
  computeUserDefaultsPropagation,
  getChangedPlatformDefaultKeys,
  mergePlatformDefaults,
  normalizeLandingPage,
  normalizePlatformLanguage,
  validatePlatformDefaultsInput,
  type UserSnapshotForDefaults,
} from './platform-defaults.ts';

function makeUserSnapshot(overrides: Partial<UserSnapshotForDefaults> = {}): UserSnapshotForDefaults {
  return {
    id: 1,
    appearanceTheme: 'light',
    learningExperience: 'beginner',
    preferredLang: 'en',
    layoutPreference: 'automatic',
    progressionMode: 'automatic',
    profileVisibility: 'public',
    notificationPrefsJson: {
      competitions: true,
      teamChat: true,
      securityAlerts: true,
      achievements: true,
    },
    ...overrides,
  };
}

test('Initial platform defaults set Light theme, Beginner level, English language, and Home landing page', () => {
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultTheme, 'light');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel, 'beginner');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultLanguage, 'en');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultLandingPage, 'home');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference, 'automatic');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode, 'automatic');
  assert.equal(INITIAL_PLATFORM_DEFAULTS.autoShowOnboarding, true);
});

test('Validation rejects invalid theme, level, language, or admin landing page values', () => {
  const invalid = validatePlatformDefaultsInput({
    defaultTheme: 'neon',
    defaultLearningLevel: 'grandmaster',
    defaultLanguage: 'zz',
    defaultLandingPage: 'admin',
    autoShowOnboarding: 'yes',
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.equal(invalid.errors.length, 5);
  }

  const valid = validatePlatformDefaultsInput({
    defaultTheme: 'dark',
    defaultLearningLevel: 'intermediate',
    defaultLanguage: 'hi',
    defaultLandingPage: 'learn-kali',
    autoShowOnboarding: false,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.defaults.defaultTheme, 'dark');
    assert.equal(valid.defaults.defaultLearningLevel, 'intermediate');
    assert.equal(valid.defaults.defaultLanguage, 'hi');
    assert.equal(valid.defaults.defaultLandingPage, 'learn-kali');
    assert.equal(valid.defaults.autoShowOnboarding, false);
  }
});

test('Selective propagation respects personal user overrides unless all_users is explicitly selected', () => {
  const prev = mergePlatformDefaults({});
  const next = mergePlatformDefaults({
    defaultTheme: 'dark',
    defaultLearningLevel: 'intermediate',
    defaultLanguage: 'hi',
    defaultLandingPage: 'labs',
  });
  const changed = getChangedPlatformDefaultKeys(prev, next);
  assert.deepEqual(changed.sort(), [
    'defaultLandingPage',
    'defaultLanguage',
    'defaultLearningLevel',
    'defaultTheme',
  ]);

  // User customized theme & language personally, but did NOT customize learning level or landing page
  const userWithCustomThemeAndLang = makeUserSnapshot({
    appearanceTheme: 'light',
    learningExperience: 'beginner',
    preferredLang: 'en',
  });
  const metaWithCustomThemeAndLang = {
    landingPage: 'home' as const,
    customized: {
      theme: true,
      language: true,
    },
  };

  // Scope 1: new_users_only touches nobody
  assert.equal(
    computeUserDefaultsPropagation({
      user: userWithCustomThemeAndLang,
      meta: metaWithCustomThemeAndLang,
      previousDefaults: prev,
      nextDefaults: next,
      changedKeys: changed,
      applyScope: 'new_users_only',
    }),
    null,
  );

  // Scope 2: uncustomized_users updates ONLY uncustomized learningLevel & landingPage, leaving theme & language untouched
  const uncustomizedResult = computeUserDefaultsPropagation({
    user: userWithCustomThemeAndLang,
    meta: metaWithCustomThemeAndLang,
    previousDefaults: prev,
    nextDefaults: next,
    changedKeys: changed,
    applyScope: 'uncustomized_users',
  });
  assert.ok(uncustomizedResult);
  assert.equal(uncustomizedResult.userPatch.appearanceTheme, undefined);
  assert.equal(uncustomizedResult.userPatch.preferredLang, undefined);
  assert.equal(uncustomizedResult.userPatch.learningExperience, 'intermediate');
  assert.equal(uncustomizedResult.nextMeta.landingPage, 'labs');
  assert.equal(uncustomizedResult.nextMeta.customized.theme, true);
  assert.equal(uncustomizedResult.nextMeta.customized.language, true);

  // Scope 3: all_users updates everything & clears overridden customization flags
  const allUsersResult = computeUserDefaultsPropagation({
    user: userWithCustomThemeAndLang,
    meta: metaWithCustomThemeAndLang,
    previousDefaults: prev,
    nextDefaults: next,
    changedKeys: changed,
    applyScope: 'all_users',
  });
  assert.ok(allUsersResult);
  assert.equal(allUsersResult.userPatch.appearanceTheme, 'dark');
  assert.equal(allUsersResult.userPatch.preferredLang, 'hi');
  assert.equal(allUsersResult.userPatch.learningExperience, 'intermediate');
  assert.equal(allUsersResult.nextMeta.landingPage, 'labs');
  assert.equal(allUsersResult.nextMeta.customized.theme, undefined);
  assert.equal(allUsersResult.nextMeta.customized.language, undefined);
});

test('Legacy safety protects pre-existing user expert/hindi selections when no meta record exists', () => {
  const prev = mergePlatformDefaults({});
  const next = mergePlatformDefaults({
    defaultLearningLevel: 'intermediate',
    defaultLanguage: 'en',
  });
  const legacyCustomUser = makeUserSnapshot({
    learningExperience: 'expert',
    preferredLang: 'hi',
  });

  const plan = computeUserDefaultsPropagation({
    user: legacyCustomUser,
    meta: null,
    previousDefaults: prev,
    nextDefaults: next,
    changedKeys: ['defaultLearningLevel'],
    applyScope: 'uncustomized_users',
  });
  assert.equal(plan, null);
  assert.equal(normalizeLandingPage('invalid'), 'home');
  assert.equal(normalizePlatformLanguage('fr'), 'en');
});
