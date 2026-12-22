'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { mascararEmail } from '@/lib/email-mascara';
import { useServicos } from '@/lib/servicos/contexto';
import { AUTH, LINKS_LEGAIS, SEGURANCA, rotuloPapeis } from '@/lib/textos';
import type { Papel } from '@/lib/validacao/comum';
import { Alerta, BotaoEnvio, CampoSenha, CascaAuth, RodapeLegal, Requisitos, Rotulo } from '../ui';
import { FluxoMfaConfigurar } from './mfa';

/** O que a consulta pública mostra do convite antes do login. O e-mail vem MASCARADO (ma***@exemplo.com). */
export interface DadosConvite {
  consultorio: string;
  papeis: Papel[];
  email: string;
}

type Etapa = 'senha' | 'mfa' | 'invalido' | 'entrar' | 'outro-email';

/**
 * `existente`: o e-mail já tinha conta (o link do e-mail é só /convite#token). Não se cria nem se troca senha:
 * se já há sessão com código de segurança, aceita direto; senão, manda entrar primeiro.
 */
export function FluxoConvite({ token, convite = null, tokenValido = true, existente = false }: { token: string; convite?: DadosConvite | null; tokenValido?: boolean; existente?: boolean }) {
  const { auth, acoes } = useServicos();
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>(tokenValido ? 'senha' : 'invalido');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<'nenhum' | 'senha' | 'falha' | 'sem-sessao'>('nenhum');

  const tamanhoOk = senha.length >= 12;
  const iguaisOk = senha.length > 0 && senha === senha2;

  async function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (carregando) return;
    if (!tamanhoOk || !iguaisOk) return setAviso('senha');
    setAviso('nenhum');
    setCarregando(true);
    const r = await auth.definirSenhaConvite(senha);
    setCarregando(false);
    if (r.tipo === 'ok') setEtapa('mfa');
    else setAviso(r.tipo === 'sem-sessao' ? 'sem-sessao' : 'falha');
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

  const jaTentou = useRef(false);
  useEffect(() => {
    if (!existente || !tokenValido || jaTentou.current) return;
    jaTentou.current = true;
    auth.situacaoMfa().then(async (situacao) => {
      if (situacao === 'sem-sessao') return setEtapa('entrar');
      // Logado com OUTRA conta: o aceite nem é tentado (o banco também recusaria). Compara só a máscara do e-mail.
      const logado = await auth.emailDaSessao();
      if (logado === null || !convite || mascararEmail(logado) !== convite.email) return setEtapa('outro-email');
      if (situacao === 'pronto') {
        if (!(await aceitar())) setEtapa('entrar');
      } else setEtapa('entrar');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (existente && etapa === 'senha') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="titulo-ver">
          <h1 id="titulo-ver" className="so-leitor">{AUTH.convite.tituloGenerico}</h1>
          <p role="status" className="sem-margem">{AUTH.convite.carregandoConvite}</p>
        </section>
      </CascaAuth>
    );
  }

  if (etapa === 'outro-email') {
    const o = AUTH.convite.outroEmail;
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="titulo-outro">
          <h1 id="titulo-outro">{o.titulo}</h1>
          <p className="lead">{o.texto}</p>
          <button
            type="button"
            className="botao cheio"
            onClick={async () => {
              await auth.sair();
              router.replace('/entrar');
            }}
          >
            {o.sair}
          </button>
        </section>
      </CascaAuth>
    );
  }

  if (etapa === 'entrar') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="titulo-ent">
          <h1 id="titulo-ent">{AUTH.convite.entrarPrimeiro.titulo}</h1>
          <p className="lead">{AUTH.convite.entrarPrimeiro.texto}</p>
          <a className="botao cheio" href="/entrar">{AUTH.convite.entrarPrimeiro.entrar}</a>
        </section>
      </CascaAuth>
    );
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
        {aviso === 'falha' ? <Alerta tipo="erro" titulo={t.falha.titulo}>{t.falha.texto}</Alerta> : null}
        {aviso === 'sem-sessao' ? <Alerta tipo="erro" titulo={t.semSessao.titulo}>{t.semSessao.texto}</Alerta> : null}
        <form onSubmit={continuar} noValidate>
          {convite ? (
            <div className="campo">
              <Rotulo id="email">{t.email}</Rotulo>
              <input className="entrada" id="email" name="email" type="text" autoComplete="off" readOnly value={convite.email} aria-describedby="aj-email" />
              <p className="ajuda" id="aj-email">
                {t.emailAjuda}
              </p>
            </div>
          ) : null}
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
