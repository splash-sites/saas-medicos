import { describe, expect, it } from 'vitest';
import {
  aceitarConviteEntrada,
  convidarMembroEntrada,
  criarConsultorioEntrada,
  desativarMembroEntrada,
  mudarPapelEntrada,
  trocarConsultorioEntrada,
} from '@/lib/validacao/acoes';
import { email, fusoHorario, literalPapeis, papeis, slug, tokenConvite, uuid } from '@/lib/validacao/comum';

const ID = '3f2b8c1e-5d4a-4e9b-8c7d-1a2b3c4d5e6f';

describe('schemas comuns', () => {
  it('uuid', () => {
    expect(uuid.safeParse(ID).success).toBe(true);
    for (const ruim of ['', 'abc', '1', ID + 'x', null, 5, "1' or '1'='1"]) expect(uuid.safeParse(ruim).success).toBe(false);
  });
  it('e-mail: normaliza e limita', () => {
    expect(email.parse('  Pessoa.Teste@Example.COM ')).toBe('pessoa.teste@example.com');
    expect(email.safeParse('sem-arroba').success).toBe(false);
    expect(email.safeParse('a'.repeat(250) + '@example.com').success).toBe(false);
  });
  it('papéis: 1 a 4, sem repetição, só os fixos', () => {
    expect(papeis.safeParse(['admin', 'medico']).success).toBe(true);
    expect(papeis.safeParse([]).success).toBe(false);
    expect(papeis.safeParse(['admin', 'admin']).success).toBe(false);
    expect(papeis.safeParse(['superusuario']).success).toBe(false);
    expect(papeis.safeParse(['admin', 'medico', 'secretaria', 'financeiro', 'admin']).success).toBe(false);
  });
  it('slug', () => {
    for (const ok of ['aurora', 'clinica-do-bem', 'a1b']) expect(slug.safeParse(ok).success, ok).toBe(true);
    for (const ruim of ['', 'ab', '-ab', 'ab-', 'Aurora', 'com espaço', 'a_b_c', 'x'.repeat(41), '../etc']) expect(slug.safeParse(ruim).success, ruim).toBe(false);
  });
  it('fuso horário', () => {
    expect(fusoHorario.safeParse('America/Sao_Paulo').success).toBe(true);
    expect(fusoHorario.safeParse('Marte/Olympus').success).toBe(false);
    expect(fusoHorario.safeParse('').success).toBe(false);
  });
  it('token de convite: 43 caracteres base64url', () => {
    expect(tokenConvite.safeParse('A'.repeat(43)).success).toBe(true);
    for (const ruim of ['A'.repeat(42), 'A'.repeat(44), 'A'.repeat(42) + '=', 'A'.repeat(42) + '/', '']) expect(tokenConvite.safeParse(ruim).success).toBe(false);
  });
  it('literal de papéis para o Postgres', () => {
    expect(literalPapeis(['admin', 'medico'])).toBe('{admin,medico}');
  });
});

describe('schemas das ações', () => {
  it('criarConsultorio: fuso padrão e campos extras recusados', () => {
    expect(criarConsultorioEntrada.parse({ nome: ' Clínica Fictícia ', slug: 'clinica-ficticia' })).toEqual({
      nome: 'Clínica Fictícia',
      slug: 'clinica-ficticia',
      fuso: 'America/Sao_Paulo',
    });
    expect(criarConsultorioEntrada.safeParse({ nome: 'x', slug: 'clinica-ficticia' }).success).toBe(false);
    expect(criarConsultorioEntrada.safeParse({ nome: 'Clínica', slug: 'clinica-ficticia', admin: true }).success).toBe(false);
  });
  it('as demais recusam campos extras e ids inválidos', () => {
    expect(convidarMembroEntrada.safeParse({ email: 'a@example.com', papeis: ['medico'], consultorioId: ID }).success).toBe(false);
    expect(aceitarConviteEntrada.safeParse({ token: 'A'.repeat(43), extra: 1 }).success).toBe(false);
    expect(mudarPapelEntrada.safeParse({ membroId: 'x', papeis: ['admin'] }).success).toBe(false);
    expect(desativarMembroEntrada.safeParse({ membroId: ID }).success).toBe(true);
    expect(trocarConsultorioEntrada.safeParse({ consultorioId: ID, extra: 1 }).success).toBe(false);
  });
});
