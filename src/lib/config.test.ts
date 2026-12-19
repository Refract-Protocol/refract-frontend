import { describe, expect, it } from 'vitest';

import { api, config, realtime } from './config';

describe('config', () => {
  it('freezes the realtime config', () => {
    expect(Object.isFrozen(config.realtime)).toBe(true);
    expect(Object.isFrozen(realtime)).toBe(true);
  });

  it('deeply freezes nested config objects', () => {
    expect(Object.isFrozen(realtime.reconnect)).toBe(true);
    expect(Object.isFrozen(realtime.heartbeat)).toBe(true);
  });

  it('freezes the api and aggregate config', () => {
    expect(Object.isFrozen(api)).toBe(true);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('throws when attempting to mutate a frozen config object', () => {
    expect(() => {
      (realtime as { timeout: number }).timeout = 0;
    }).toThrow();
  });

  it('keeps the existing readable fields while blocking nested API mutations', () => {
    expect(config.api.baseUrl).toBe('/api');
    expect(config.api.timeout).toBe(30_000);
    expect(() => {
      (config.api as { timeout: number }).timeout = 1;
    }).toThrow();
    expect(config.api.timeout).toBe(30_000);
  });
});
