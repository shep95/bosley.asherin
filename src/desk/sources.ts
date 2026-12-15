/**
 * The one list of what /api/feed serves. The server reads `ttl` (how long an
 * answer is kept, in seconds); the browser reads `poll` (how often a desk
 * asks again, in seconds; 0 = once). Adding a source here is what makes it
 * exist on both sides, so the two can never drift apart.
 */
export const SOURCES = {
  news: { ttl: 120, poll: 120 },
  outlets: { ttl: 120, poll: 120 },
  counter: { ttl: 300, poll: 0 },
  streams: { ttl: 300, poll: 300 },
  crypto: { ttl: 60, poll: 30 },
  chain: { ttl: 10, poll: 10 },
  defi: { ttl: 600, poll: 600 },
  fx: { ttl: 3600, poll: 900 },
  macro: { ttl: 43_200, poll: 0 },
  tech: { ttl: 43_200, poll: 0 },
  banks: { ttl: 21_600, poll: 0 },
  wealth: { ttl: 21_600, poll: 0 },
  living: { ttl: 21_600, poll: 0 },
  chart: { ttl: 300, poll: 300 },
  dayrecord: { ttl: 43_200, poll: 0 },
  pulse: { ttl: 300, poll: 300 },
  stories: { ttl: 300, poll: 300 },
  founders: { ttl: 900, poll: 900 },
  elections: { ttl: 21_600, poll: 0 },
  travel: { ttl: 900, poll: 0 },
  owners: { ttl: 86_400, poll: 0 },
  read: { ttl: 900, poll: 0 },
  whales: { ttl: 300, poll: 300 },
  gov: { ttl: 3600, poll: 0 },
  infra: { ttl: 21600, poll: 0 },
  infradns: { ttl: 21600, poll: 0 },
  infraworld: { ttl: 1800, poll: 0 },
  entity: { ttl: 21600, poll: 0 },
  quakes: { ttl: 600, poll: 600 },
  predictions: { ttl: 300, poll: 300 },
  market: { ttl: 60, poll: 120 },
  symbols: { ttl: 86_400, poll: 0 },
  quote: { ttl: 60, poll: 60 },
} as const;

export type Source = keyof typeof SOURCES;
export const isSource = (s: string): s is Source => Object.hasOwn(SOURCES, s);

/** Server-only upkeep sources: not polled by any desk. */
export const UPKEEP = { pubcheck: { ttl: 600 }, probe: { ttl: 60 }, chartcheck: { ttl: 300 }, health: { ttl: 120 } } as const;
