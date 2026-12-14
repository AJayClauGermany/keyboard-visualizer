import type { DeadKeyTable, LayoutData, Platform, PlatformBundle } from '../model/types';

/** Generated bundles are split per platform so each loads as its own chunk. */
const loaders: Record<Platform, () => Promise<{ default: PlatformBundle }>> = {
  windows: () => import('../../data/windows.json') as Promise<{ default: PlatformBundle }>,
  macos: () => import('../../data/macos.json') as Promise<{ default: PlatformBundle }>,
  linux: () => import('../../data/linux.json') as Promise<{ default: PlatformBundle }>,
};

export interface Catalog {
  layouts: LayoutData[];
  byId: Map<string, LayoutData>;
  /** Dead-key tables, keyed by `${platform}:${tableId}`; layouts' deadTable ids are rewritten to match. */
  deadTables: Record<string, DeadKeyTable>;
}

export function buildCatalog(bundles: PlatformBundle[]): Catalog {
  const layouts: LayoutData[] = [];
  const deadTables: Record<string, DeadKeyTable> = {};
  for (const b of bundles) {
    for (const [id, t] of Object.entries(b.deadTables)) deadTables[`${b.platform}:${id}`] = t;
    for (const l of b.layouts) {
      layouts.push(l.deadTable ? { ...l, deadTable: `${b.platform}:${l.deadTable}` } : l);
    }
  }
  return { layouts, byId: new Map(layouts.map((l) => [l.id, l])), deadTables };
}

export async function loadCatalog(platforms: Platform[] = ['windows', 'macos', 'linux']): Promise<Catalog> {
  const bundles = await Promise.all(platforms.map((p) => loaders[p]().then((m) => m.default)));
  return buildCatalog(bundles);
}
