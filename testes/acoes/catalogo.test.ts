import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogo } from '@/server/acoes';

const RAIZ = join(__dirname, '..', '..');
const CASOS = ['1 sucesso', '2 sem login', '3 papel errado', '4 outro consultório', '5 entrada inválida'] as const;

const TEM_EXPECT = /\bexpect(?:\.\w+)?\(/;

/** O trecho do caso: do título até o próximo `it(`. Texto vazio se o caso não existe. */
export function corpoDoCaso(texto: string, caso: string): string {
  const inicio = texto.search(new RegExp(`\\bit\\(\\s*['"\`]${caso}`));
  if (inicio < 0) return '';
  const resto = texto.slice(inicio + 3);
  const fim = resto.search(/\n\s*it\(/);
  return fim === -1 ? resto : resto.slice(0, fim);
}

describe('prova do catálogo: o caso precisa afirmar algo (F-8)', () => {
  it('teste vazio com o título certo NÃO passa; com expect passa; título ausente não passa', () => {
    const vazio = "it('1 sucesso', () => {});\nit('2 sem login', async () => { expect(1).toBe(1); });";
    expect(corpoDoCaso(vazio, '1 sucesso')).not.toMatch(TEM_EXPECT);
    expect(corpoDoCaso(vazio, '2 sem login')).toMatch(TEM_EXPECT);
    expect(corpoDoCaso(vazio, '3 papel errado')).toBe('');
  });
});

describe('catálogo de Server Actions (escopo 5.3)', () => {
  it('o catálogo não está vazio e não repete nome', () => {
    expect(catalogo.length).toBeGreaterThanOrEqual(6);
    const nomes = catalogo.map((e) => e.acao.definicao.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  for (const entrada of catalogo) {
    describe(entrada.acao.definicao.nome, () => {
      const arquivo = join(RAIZ, 'testes', 'acoes', entrada.modulo, `${entrada.arquivo}.test.ts`);

      it('tem arquivo de teste', () => {
        expect(existsSync(arquivo), arquivo).toBe(true);
      });

      for (const caso of CASOS) {
        it(`tem o caso "${caso}"`, () => {
          const texto = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '';
          expect(corpoDoCaso(texto, caso), `o caso "${caso}" não tem nenhum expect`).toMatch(TEM_EXPECT);
        });
      }

      it('o arquivo da ação existe', () => {
        expect(existsSync(join(RAIZ, 'src', 'server', 'acoes', entrada.modulo, `${entrada.arquivo}.ts`))).toBe(true);
      });
    });
  }

  it('todo arquivo de ação em src/server/acoes/<modulo>/ está registrado no catálogo', () => {
    const base = join(RAIZ, 'src', 'server', 'acoes');
    const noDisco: string[] = [];
    for (const modulo of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const arquivo of readdirSync(join(base, modulo.name)).filter((a) => a.endsWith('.ts'))) {
        noDisco.push(`${modulo.name}/${arquivo.replace(/\.ts$/, '')}`);
      }
    }
    const registrados = catalogo.map((e) => `${e.modulo}/${e.arquivo}`);
    expect(noDisco.sort()).toEqual(registrados.sort());
  });

  it('a fachada "use server" expõe exatamente as ações do catálogo', () => {
    const fachada = readFileSync(join(RAIZ, 'src', 'app', 'acoes-equipe.ts'), 'utf8');
    const exportadas = [...fachada.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]);
    expect(exportadas.sort()).toEqual(catalogo.map((e) => e.acao.definicao.nome).sort());
    expect(fachada.startsWith("'use server';")).toBe(true);
  });

  it('toda ação define escopo e, se for de consultório, os papéis permitidos', () => {
    for (const { acao } of catalogo) {
      const d = acao.definicao;
      expect(['consultorio', 'usuario']).toContain(d.escopo);
      if (d.escopo === 'consultorio') expect((d.papeis ?? []).length).toBeGreaterThan(0);
    }
  });
});
