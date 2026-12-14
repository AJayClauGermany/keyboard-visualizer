import { describe, expect, it } from 'vitest';
import windows from '../../data/windows.json';
import macos from '../../data/macos.json';
import linux from '../../data/linux.json';
import usageJson from '../../data/usage.json';
import { buildCatalog } from './load';
import type { PlatformBundle } from '../model/types';
import type { UsageData } from './usage';

const catalog = buildCatalog([windows, macos, linux] as unknown as PlatformBundle[]);
const usage = usageJson as UsageData;
const users = (id: string) => usage.layouts[id]?.users ?? 0;

describe('usage weights', () => {
  it('covers exactly the layouts in the catalog', () => {
    expect(Object.keys(usage.layouts).sort()).toEqual(catalog.layouts.map((l) => l.id).sort());
  });

  it('sums to the assigned total, which is most of all users', () => {
    const sum = Object.values(usage.layouts).reduce((s, l) => s + l.users, 0);
    expect(Math.abs(sum - usage.assignedUsers) / usage.assignedUsers).toBeLessThan(1e-4);
    expect(usage.assignedUsers / usage.totalUsers).toBeGreaterThan(0.85);
  });

  it('pairs only point at existing layouts on the same platform', () => {
    for (const [id, l] of Object.entries(usage.layouts)) {
      if (!l.pair) continue;
      const pair = catalog.byId.get(l.pair);
      expect(pair, `${id} → ${l.pair}`).toBeDefined();
      expect(pair!.platform).toBe(catalog.byId.get(id)!.platform);
    }
    expect(usage.layouts['windows/ru']!.pair).toBe('windows/en');
    expect(usage.layouts['linux/ru']!.pair).toBe('linux/us');
    expect(usage.layouts['windows/de']!.pair).toBeUndefined();
  });

  it('ranks the defaults of big markets far above niche layouts', () => {
    expect(users('windows/en')).toBeGreaterThan(users('windows/de'));
    expect(users('windows/de')).toBeGreaterThan(10 * users('windows/en-dvorak'));
    // Alternatives share about 1 % of their language's users.
    expect(users('windows/en-dvorak')).toBeLessThan(0.005 * users('windows/en'));
    expect(users('linux/us-dvorak')).toBeGreaterThan(0);
    expect(users('windows/de')).toBeGreaterThan(users('windows/de-CH'));
    expect(users('macos/en')).toBeGreaterThan(users('macos/en-colemak'));
    expect(users('windows/got')).toBe(0);
  });
});
