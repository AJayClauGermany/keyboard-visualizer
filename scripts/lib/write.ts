import { writeFileSync } from 'node:fs';
import type { PlatformBundle } from '../../src/lib/model/types.ts';
import { stableStringify } from './common.ts';

/** Write a bundle with one layout per line, so regenerated data produces readable diffs. */
export function writeBundle(path: string, bundle: PlatformBundle): void {
  const layouts = [...bundle.layouts].sort((a, b) => a.id.localeCompare(b.id));
  const head = stableStringify({ platform: bundle.platform, generatedFrom: bundle.generatedFrom, deadTables: bundle.deadTables });
  const body = layouts.map((l) => '  ' + stableStringify(l)).join(',\n');
  writeFileSync(path, `${head.slice(0, -1)},\n"layouts":[\n${body}\n]}\n`);
}
