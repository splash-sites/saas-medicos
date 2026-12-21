'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useServicos } from '@/lib/servicos/contexto';
import { AUTH, LINKS_LEGAIS, SEGURANCA, rotuloPapeis } from '@/lib/textos';
import type { Papel } from '@/lib/validacao/comum';
import { Alerta, BotaoEnvio, CampoSenha, CascaAuth, RodapeLegal, Requisitos, Rotulo } from '../ui';
import { FluxoMfaConfigurar } from './mfa';

/** O que o servidor consegue mostrar do convite antes do login (hoje nada: falta a consulta pública, ver DECISOES.md). */
export interface DadosConvite {
  consultorio: string;
  papeis: Papel[];
  email: string;
  nome?: string;
}

type Etapa = 'senha' | 'mfa' | 'invalido';
const EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function FluxoConvite({ token, convite = null, tokenValido = true }: { token: string; convite?: DadosConvite | null; tokenValido?: boolean }) {
  const { auth, acoes } = useServicos();
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>(tokenValido ? 'senha' : 'invalido');
  const [nome, setNome] = useState(convite?.nome ?? '');
  const [email, setEmail] = useState(convite?.email ?? '');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<'nenhum' | 'dados' | 'senha' | 'falha' | 'confirmar-email'>('nenhum');

  const tamanhoOk = senha.length >= 12;
  const iguaisOk = senha.length > 0 && senha === senha2;

  async function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (carregando) return;
    if (nome.trim().length < 2 || !EMAIL_SIMPLES.test(email.trim())) return setAviso('dados');
    if (!tamanhoOk || !iguaisOk) return setAviso('senha');
    setAviso('nenhum');
    setCarregando(true);
    const r = await auth.criarConta({ nome: nome.trim(), email: email.trim().toLowerCase(), senha });
    setCarregando(false);
    if (r.tipo === 'ok') setEtapa('mfa');
    else setAviso(r.tipo === 'confirmar-email' ? 'confirmar-email' : 'falha');
  }

  /** Depois do código certo: o servidor confere o token, o e-mail e a validade. Qualquer recusa vira a mesma tela. */
  async function aceitar(): Promise<boolean> {
    const r = await acoes.aceitarConvite({ token });
    if (r.ok) {
      router.replace('/');
      return true;
    }
    if (r.erro.codigo === 'NAO_ENCONTRADO') {
      setEtapa('invalido');
      return true;
    }
    return false;
  }

  if (etapa === 'invalido') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="titulo-inv">
          <h1 id="titulo-inv">{SEGURANCA.conviteInvalido.titulo}</h1>
          <p className="lead">{SEGURANCA.conviteInvalido.texto}</p>
          <a className="botao secundario cheio" href="/entrar">
            {AUTH.convite.jaTenhoConta}
          </a>
        </section>
      </CascaAuth>
    );
  }

  const passos = (atual: 1 | 2) => (
    <ol className="passos" aria-label="Passos do convite">
      {AUTH.convite.passos.map((rotulo, i) => (
        <li key={rotulo} aria-current={i + 1 === atual ? 'step' : undefined} className={i + 1 < atual ? 'feito' : undefined}>
          {i + 1 === atual ? <span className="so-leitor">{AUTH.convite.passoAtual}</span> : null}
          {rotulo}
        </li>
      ))}
    </ol>
  );

  if (etapa === 'mfa') {
    return (
      <CascaAuth legal>
        <section className="cartao largo" aria-label={AUTH.mfaConfigurar.titulo}>
          {passos(2)}
          <FluxoMfaConfigurar modo="convite" aoAtivar={aceitar} />
        </section>
      </CascaAuth>
    );
  }

  const t = AUTH.convite;
  return (
    <CascaAuth>
      <section className="cartao" aria-labelledby="titulo-senha">
        {passos(1)}
        <h1 id="titulo-senha">{convite ? t.tituloComConsultorio(convite.consultorio) : t.tituloGenerico}</h1>
        <p className="lead">
          {convite ? (
            <>
              {t.leadComPapel} <strong>{rotuloPapeis(convite.papeis)}</strong>. {t.leadComPapelFim}
            </>
          ) : (
            t.leadGenerico
          )}
        </p>
        {aviso === 'senha' ? <Alerta tipo="erro" titulo={t.erroSenha.titulo}>{t.erroSenha.texto}</Alerta> : null}
        {aviso === 'dados' ? <Alerta tipo="erro" titulo={t.erroDados.titulo}>{t.erroDados.texto}</Alerta> : null}
        {aviso === 'falha' ? <Alerta tipo="erro" titulo={t.falha.titulo}>{t.falha.texto}</Alerta> : null}
        {aviso === 'confirmar-email' ? <Alerta tipo="info" titulo={t.confirmarEmail.titulo}>{t.confirmarEmail.texto}</Alerta> : null}
        <form onSubmit={continuar} noValidate>
          <div className="campo">
            <Rotulo id="nome">{t.nome}</Rotulo>
            <input className="entrada" id="nome" name="nome" autoComplete="name" required value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="campo">
            <Rotulo id="email">{t.email}</Rotulo>
            <input
              className="entrada"
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              readOnly={!!convite}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby="aj-email"
            />
            <p className="ajuda" id="aj-email">
              {convite ? t.emailAjuda : t.emailAjudaLivre}
            </p>
          </div>
          <CampoSenha id="nova" rotulo={t.senha} valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda={t.senhaAjuda} descritoPor="requisitos-convite">
            <div id="requisitos-convite">
              <Requisitos tamanhoOk={tamanhoOk} iguaisOk={iguaisOk} />
            </div>
          </CampoSenha>
          <div className="campo">
            <Rotulo id="nova2">{t.repita}</Rotulo>
            <input className="entrada" id="nova2" name="nova2" type="password" autoComplete="new-password" required value={senha2} onChange={(e) => setSenha2(e.target.value)} />
          </div>
          <p className="ajuda mb-4">
            {t.ciencia} <a href={LINKS_LEGAIS.privacidade.href}>{LINKS_LEGAIS.privacidade.rotulo}</a> {t.cienciaE}{' '}
            <a href={LINKS_LEGAIS.termos.href}>{LINKS_LEGAIS.termos.rotulo}</a>.
          </p>
          <BotaoEnvio carregando={carregando} textoCarregando={t.salvando}>
            {t.continuar}
          </BotaoEnvio>
        </form>
      </section>
      <RodapeLegal />
    </CascaAuth>
  );
}
