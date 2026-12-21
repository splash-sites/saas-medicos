'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useServicos } from '@/lib/servicos/contexto';
import type { ResultadoCodigo } from '@/lib/servicos/tipos';
import { AUTH, CONTATO, SEGURANCA } from '@/lib/textos';
import { Alerta, BotaoEnvio, CampoCodigo, CascaAuth, Esqueleto } from '../ui';

type EstadoCodigo = 'normal' | 'carregando' | 'erro' | 'bloqueio';

const CODIGO_VALIDO = /^\d{6}$/;

function agruparChave(chave: string): string {
  return chave.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}

function Perdeu({ introducao, curta = false }: { introducao: string; curta?: boolean }) {
  return (
    <p className="ajuda">
      <strong>Perdeu o celular{curta ? ' depois' : ''}?</strong> {introducao} <span className="marcador">{CONTATO}</span>. {AUTH.mfaConfigurar.perdeuFim}
    </p>
  );
}

/**
 * Ativar o 2FA (primeira entrada e passo 2 do convite). Sem botão "pular": o código é obrigatório.
 * `aoAtivar` (convite) roda depois do código certo; devolve false se não deu certo.
 */
export function FluxoMfaConfigurar({ modo = 'pagina', aoAtivar }: { modo?: 'pagina' | 'convite'; aoAtivar?: () => Promise<boolean> }) {
  const { auth } = useServicos();
  const router = useRouter();
  const [preparo, setPreparo] = useState<'preparando' | 'pronto' | 'erro'>('preparando');
  const [dados, setDados] = useState<{ fatorId: string; qrCode: string; chave: string } | null>(null);
  const [codigo, setCodigo] = useState('');
  const [estado, setEstado] = useState<EstadoCodigo>('normal');
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [falhaFinal, setFalhaFinal] = useState(false);
  const [ativado, setAtivado] = useState(false);
  const [copiada, setCopiada] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (modo === 'pagina') {
        const situacao = await auth.situacaoMfa();
        if (!vivo) return;
        if (situacao === 'sem-sessao') return router.replace('/entrar');
        if (situacao === 'codigo') return router.replace('/2fa');
        if (situacao === 'pronto') return router.replace('/');
      }
      const r = await auth.prepararMfa();
      if (!vivo) return;
      if (r.tipo === 'ok') {
        setDados({ fatorId: r.fatorId, qrCode: r.qrCode, chave: r.chave });
        setPreparo('pronto');
      } else setPreparo('erro');
    })();
    return () => {
      vivo = false;
    };
  }, [auth, modo, router, tentativa]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (estado === 'carregando' || !dados) return;
    if (!CODIGO_VALIDO.test(codigo)) {
      setErroCampo(AUTH.codigoInvalido);
      return;
    }
    setErroCampo(null);
    setFalhaFinal(false);
    setEstado('carregando');
    const r: ResultadoCodigo = await auth.confirmarMfa(dados.fatorId, codigo);
    if (r.tipo === 'ok') {
      if (aoAtivar) {
        const deuCerto = await aoAtivar();
        if (!deuCerto) {
          setFalhaFinal(true);
          setEstado('normal');
        }
        return;
      }
      setAtivado(true);
      return;
    }
    setEstado(r.tipo === 'limite' ? 'bloqueio' : 'erro');
  }

  async function copiar() {
    if (!dados) return;
    try {
      await navigator.clipboard.writeText(dados.chave.replace(/\s+/g, ''));
      setCopiada(true);
    } catch {
      setCopiada(false);
    }
  }

  const t = AUTH.mfaConfigurar;
  if (ativado) {
    return (
      <CascaAuth>
        <section className="cartao" aria-labelledby="titulo-ok">
          <Alerta tipo="ok" titulo={t.pronto.aviso}>
            {t.pronto.avisoTexto}
          </Alerta>
          <h1 id="titulo-ok" className="titulo-cartao">
            {t.pronto.titulo}
          </h1>
          <p className="lead">{t.pronto.lead}</p>
          <a className="botao cheio" href="/">
            {t.pronto.continuar}
          </a>
        </section>
      </CascaAuth>
    );
  }

  const conteudo = (
    <>
      <h1 id="titulo">{t.titulo}</h1>
      <p className="lead">
        {AUTH.mfaExplicacao}
        {modo === 'pagina' ? ` ${AUTH.mfaDuracao}` : ''}
      </p>
      <ol className="etapas-2fa">
        <li>
          <h2 className="titulo-etapa">{t.passo1}</h2>
          <p className="sem-margem">{modo === 'pagina' ? t.passo1Texto : t.passo1Curto}</p>
        </li>
        <li>
          <h2 className="titulo-etapa">{t.passo2}</h2>
          <p className="sem-margem">{modo === 'pagina' ? t.passo2Texto : t.passo2Curto}</p>
          {preparo === 'preparando' ? (
            <div className="qr-area" role="status">
              <Esqueleto className="alto" />
              <span className="so-leitor">{t.gerando}</span>
            </div>
          ) : null}
          {preparo === 'erro' ? (
            <div className="mt-3">
              <Alerta tipo="erro" titulo={t.falhaPreparar.titulo}>
                {t.falhaPreparar.texto}
              </Alerta>
              <button
                type="button"
                className="botao secundario"
                onClick={() => {
                  setPreparo('preparando');
                  setTentativa((n) => n + 1);
                }}
              >
                {t.tentar}
              </button>
            </div>
          ) : null}
          {preparo === 'pronto' && dados ? (
            <div className="qr-area">
              <div className="qr">
                <img src={dados.qrCode} width={160} height={160} alt="QR code para adicionar esta conta no aplicativo autenticador" />
              </div>
              <div className="chave-manual">
                <span className="rotulo mt-2" id="rotulo-chave">
                  {t.chave}
                </span>
                <span className="mono" aria-labelledby="rotulo-chave">
                  {agruparChave(dados.chave)}
                </span>
                <button type="button" className="botao secundario" onClick={copiar}>
                  {t.copiar}
                </button>
                {copiada ? (
                  <p className="ajuda" role="status">
                    {t.copiada}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </li>
        <li>
          <h2 className="titulo-etapa">{modo === 'pagina' ? t.passo3 : t.passo3Curto}</h2>
          {estado === 'erro' ? (
            <Alerta tipo="erro" titulo={SEGURANCA.codigoErradoAtivacao.titulo} className="mt-3">
              {SEGURANCA.codigoErradoAtivacao.texto}
            </Alerta>
          ) : null}
          {estado === 'bloqueio' ? (
            <Alerta tipo="aviso" titulo={SEGURANCA.bloqueioCodigo.titulo} className="mt-3">
              {SEGURANCA.bloqueioCodigo.texto}
            </Alerta>
          ) : null}
          {falhaFinal ? (
            <Alerta tipo="erro" titulo={AUTH.convite.falha.titulo} className="mt-3">
              {AUTH.convite.falha.texto}
            </Alerta>
          ) : null}
          <form onSubmit={enviar} noValidate className="mt-3">
            <CampoCodigo valor={codigo} aoMudar={setCodigo} erro={erroCampo} ajuda={AUTH.codigoAjuda} />
            <BotaoEnvio cheio={false} carregando={estado === 'carregando'} textoCarregando={t.carregando} desativado={preparo !== 'pronto'}>
              {modo === 'pagina' ? t.botao : t.botaoConvite}
            </BotaoEnvio>
          </form>
        </li>
      </ol>
      {modo === 'pagina' ? <Perdeu introducao={t.perdeu} curta /> : null}
    </>
  );

  return modo === 'convite' ? (
    conteudo
  ) : (
    <CascaAuth>
      <section className="cartao largo" aria-labelledby="titulo">
        {conteudo}
      </section>
    </CascaAuth>
  );
}

/** Entradas seguintes: um campo, um botão, foco já no campo. */
export function FormularioCodigo() {
  const { auth } = useServicos();
  const router = useRouter();
  const [codigo, setCodigo] = useState('');
  const [estado, setEstado] = useState<EstadoCodigo>('normal');
  const [erroCampo, setErroCampo] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    auth.situacaoMfa().then((s) => {
      if (!vivo) return;
      if (s === 'sem-sessao') router.replace('/entrar');
      if (s === 'configurar') router.replace('/2fa/configurar');
      if (s === 'pronto') router.replace('/');
    });
    return () => {
      vivo = false;
    };
  }, [auth, router]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (estado === 'carregando') return;
    if (!CODIGO_VALIDO.test(codigo)) {
      setErroCampo(AUTH.codigoInvalido);
      return;
    }
    setErroCampo(null);
    setEstado('carregando');
    const r = await auth.verificarCodigo(codigo);
    if (r.tipo === 'ok') {
      router.replace('/');
      return;
    }
    setEstado(r.tipo === 'limite' ? 'bloqueio' : 'erro');
  }

  async function sair() {
    await auth.sair();
    router.replace('/entrar');
  }

  const t = AUTH.mfaCodigo;
  return (
    <CascaAuth>
      <section className="cartao" aria-labelledby="titulo">
        <h1 id="titulo">{t.titulo}</h1>
        <p className="lead">{t.lead}</p>
        {estado === 'erro' ? <Alerta tipo="erro" titulo={SEGURANCA.codigoErrado.titulo}>{SEGURANCA.codigoErrado.texto}</Alerta> : null}
        {estado === 'bloqueio' ? <Alerta tipo="aviso" titulo={SEGURANCA.bloqueioCodigo.titulo}>{SEGURANCA.bloqueioCodigo.texto}</Alerta> : null}
        <form onSubmit={enviar} noValidate>
          <CampoCodigo valor={codigo} aoMudar={setCodigo} erro={erroCampo} autoFocar />
          <BotaoEnvio carregando={estado === 'carregando'} textoCarregando={t.carregando}>
            {t.botao}
          </BotaoEnvio>
        </form>
        <p className="ajuda">
          <strong>{t.nunca}</strong>
        </p>
        <hr className="separador" />
        <Perdeu introducao={t.perdeu} />
        <p className="sem-margem">
          <button type="button" className="botao texto" onClick={sair}>
            {t.sair}
          </button>
        </p>
      </section>
    </CascaAuth>
  );
}
