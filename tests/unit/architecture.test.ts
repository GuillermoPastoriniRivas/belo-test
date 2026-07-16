import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..', 'src');

const PERSISTENCE_AGNOSTIC_LAYERS = ['domain', 'ports', 'services', 'routes', 'http'];

const PERSISTENCE_SIGNALS = [/@prisma\//, /generated\/prisma/, /\bPrismaClient\b/, /\bpg\b/];

function typeScriptFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      return typeScriptFiles(path);
    }

    return path.endsWith('.ts') ? [path] : [];
  });
}

describe('the services and the domain do not know the persistence engine', () => {
  for (const layer of PERSISTENCE_AGNOSTIC_LAYERS) {
    it(`src/${layer} does not mention Prisma or pg`, () => {
      const files = typeScriptFiles(join(ROOT, layer));

      expect(files.length).toBeGreaterThan(0);

      const contaminated = files.filter((file) => {
        const content = readFileSync(file, 'utf8');

        return PERSISTENCE_SIGNALS.some((signal) => signal.test(content));
      });

      expect(contaminated).toEqual([]);
    });
  }

  it('only the infrastructure and the composition root import the database client', () => {
    const allowed = ['infrastructure', 'composition-root.ts'];

    const contaminated = typeScriptFiles(ROOT)
      .filter((file) => !file.includes(join('src', 'generated')))
      .filter((file) => PERSISTENCE_SIGNALS.some((s) => s.test(readFileSync(file, 'utf8'))))
      .filter((file) => !allowed.some((allowedPath) => file.includes(allowedPath)));

    expect(contaminated).toEqual([]);
  });
});
