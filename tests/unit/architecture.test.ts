import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..', 'src');

const CAPAS_AGNOSTICAS_DE_PERSISTENCIA = ['domain', 'ports', 'services', 'routes', 'http'];

const SENIALES_DE_PERSISTENCIA = [/@prisma\//, /generated\/prisma/, /\bPrismaClient\b/, /\bpg\b/];

function archivosTypeScript(directorio: string): string[] {
  return readdirSync(directorio).flatMap((entrada) => {
    const ruta = join(directorio, entrada);

    if (statSync(ruta).isDirectory()) {
      return archivosTypeScript(ruta);
    }

    return ruta.endsWith('.ts') ? [ruta] : [];
  });
}

describe('los servicios y el dominio no conocen el motor de persistencia', () => {
  for (const capa of CAPAS_AGNOSTICAS_DE_PERSISTENCIA) {
    it(`src/${capa} no menciona Prisma ni pg`, () => {
      const archivos = archivosTypeScript(join(RAIZ, capa));

      expect(archivos.length).toBeGreaterThan(0);

      const contaminados = archivos.filter((archivo) => {
        const contenido = readFileSync(archivo, 'utf8');

        return SENIALES_DE_PERSISTENCIA.some((senial) => senial.test(contenido));
      });

      expect(contaminados).toEqual([]);
    });
  }

  it('sólo la infraestructura y el composition root importan el cliente de base de datos', () => {
    const permitidos = ['infrastructure', 'composition-root.ts'];

    const contaminados = archivosTypeScript(RAIZ)
      .filter((archivo) => !archivo.includes(join('src', 'generated')))
      .filter((archivo) => SENIALES_DE_PERSISTENCIA.some((s) => s.test(readFileSync(archivo, 'utf8'))))
      .filter((archivo) => !permitidos.some((permitido) => archivo.includes(permitido)));

    expect(contaminados).toEqual([]);
  });
});
