const overviewInFlightByKey = new Map<string, Promise<unknown>>();

export function loadOverviewSingleFlight<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
): Promise<T> {
  const existing = overviewInFlightByKey.get(cacheKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const requestPromise = fetcher().finally(() => {
    if (overviewInFlightByKey.get(cacheKey) === requestPromise) {
      overviewInFlightByKey.delete(cacheKey);
    }
  });

  overviewInFlightByKey.set(cacheKey, requestPromise);
  return requestPromise;
}

export function formatApiFailureMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const trimmed = err.message.trim();
    if (trimmed && !trimmed.includes('stack') && trimmed.length < 180) {
      return trimmed;
    }
  }
  return fallback;
}
