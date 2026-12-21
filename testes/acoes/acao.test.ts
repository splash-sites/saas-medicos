import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';
import { acao } from '@/server/acoes/acao';
import { ErroAcao, MENSAGENS } from '@/server/acoes/resultado';
import { prepararAmbienteAcoes } from '../auxiliares/ambiente-acoes';

const amb = prepararAmbienteAcoes();

/** Ação de teste que falha de formas diferentes, para provar que o cliente nunca vê detalhe interno. */
const falhar = (erro: unknown) =>
  acao({ nome: 'acaoDeTeste', entrada: z.object({}).strict(), escopo: 'usuario', executar: async () => { throw erro; } });

describe('wrapper acao: tradução de erros', () => {
  it.each([
    ['AC404', 'NAO_ENCONTRADO'],
    ['42501', 'SEM_PERMISSAO'],
    ['23505', 'CONFLITO'],
    ['22023', 'ENTRADA_INVALIDA'],
    ['22P02', 'ENTRADA_INVALIDA'],
    ['23514', 'ENTRADA_INVALIDA'],
    ['23502', 'ENTRADA_INVALIDA'],
  ])('código de banco %s vira %s', async (code, codigo) => {
    amb.sessao.entrar(amb.c.usuarios.sozinho);
    const r = await falhar(Object.assign(new Error('detalhe interno secreto'), { code }))({});
    expect(r).toMatchObject({ ok: false, erro: { codigo } });
    expect(JSON.stringify(r)).not.toContain('secreto');
  });

  it('erro desconhecido vira ERRO_INTERNO genérico e só o código vai para o log', async () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    amb.sessao.entrar(amb.c.usuarios.sozinho);
    const r = await falhar(Object.assign(new Error('relation app.pacientes cpf 123.456.789-00'), { code: 'XX000' }))({});
    expect(r).toEqual({ ok: false, erro: { codigo: 'ERRO_INTERNO', mensagem: MENSAGENS.ERRO_INTERNO } });
    const semCodigo = await falhar(new Error('boom com dado pessoal'))({});
    expect(semCodigo).toMatchObject({ ok: false, erro: { codigo: 'ERRO_INTERNO' } });
    const registrado = espiao.mock.calls.map((c) => String(c[0])).join('\n');
    expect(registrado).toContain('XX000');
    expect(registrado).toContain('desconhecido');
    expect(registrado).not.toContain('123.456');
    expect(registrado).not.toContain('dado pessoal');
    espiao.mockRestore();
  });

  it('ErroAcao mantém o código e usa a mensagem fixa', async () => {
    amb.sessao.entrar(amb.c.usuarios.sozinho);
    expect(await falhar(new ErroAcao('LIMITE_EXCEDIDO'))({})).toMatchObject({ ok: false, erro: { codigo: 'LIMITE_EXCEDIDO', mensagem: MENSAGENS.LIMITE_EXCEDIDO } });
  });

  it('entrada inválida devolve só os NOMES dos campos, nunca os valores', async () => {
    const a = acao({ nome: 'x', entrada: z.object({ senha: z.string().min(50) }), escopo: 'usuario', executar: async () => 1 });
    const r = await a({ senha: 'valor-secreto' });
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'ENTRADA_INVALIDA', campos: ['senha'] } });
    expect(JSON.stringify(r)).not.toContain('valor-secreto');
  });

  it('ação de consultório sem papéis declarados recusa todo mundo (falha fechada)', async () => {
    const a = acao({ nome: 'semPapeis', entrada: z.object({}), escopo: 'consultorio', executar: async () => 1 });
    amb.sessao.entrar(amb.c.usuarios.adminA, amb.c.A);
    expect(await a({})).toMatchObject({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } });
  });

  it('a definição fica acessível para o catálogo', () => {
    expect(falhar(new Error('x')).definicao.nome).toBe('acaoDeTeste');
  });
});
