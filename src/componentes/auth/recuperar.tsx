'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useServicos } from '@/lib/servicos/contexto';
import { AUTH, SEGURANCA } from '@/lib/textos';
import { Alerta, BotaoEnvio, CampoSenha, CascaAuth, Requisitos, Rotulo } from '../ui';

const EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pedido de nova senha. A resposta é sempre a mesma, exista a conta ou não; o e-mail só é validado no formato. */
export function FormularioPedidoSenha() {
  const { auth } = useServicos();
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState<'pedido' | 'erro-formato' | 'carregando' | 'enviado' | 'falha'>('pedido');

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (estado === 'carregando') return;
    if (!EMAIL_SIMPLES.test(email.trim())) return setEstado('erro-formato');
    setEstado('carregando');
    const r = await auth.pedirNovaSenha(email.trim().toLowerCase());
    setEstado(r.tipo === 'ok' ? 'enviado' : 'falha');
  }

  const t = AUTH.recuperar;
  if (estado === 'enviado') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="t2">
          <h1 id="t2">{t.enviadoTitulo}</h1>
          <Alerta tipo="info">{SEGURANCA.pedidoSenhaEnviado}</Alerta>
          <p>{t.enviadoTexto}</p>
          <a className="botao secundario cheio" href="/entrar">
            {t.voltar}
          </a>
        </section>
      </CascaAuth>
    );
  }
  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="t1">
        <h1 id="t1">{t.titulo}</h1>
        <p className="lead">{t.lead}</p>
        {estado === 'falha' ? <Alerta tipo="erro" titulo={AUTH.convite.falha.titulo}>{AUTH.convite.falha.texto}</Alerta> : null}
        <form onSubmit={enviar} noValidate>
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
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={estado === 'erro-formato' || undefined}
              aria-describedby={estado === 'erro-formato' ? 'e-email' : undefined}
            />
            {estado === 'erro-formato' ? (
              <p className="erro-campo" id="e-email">
                {t.emailInvalido}
              </p>
            ) : null}
          </div>
          <BotaoEnvio carregando={estado === 'carregando'} textoCarregando={t.enviando}>
            {t.enviar}
          </BotaoEnvio>
          <p className="centro mt-5 sem-margem">
            <a className="link-solto" href="/entrar">{t.voltar}</a>
          </p>
        </form>
      </section>
    </CascaAuth>
  );
}

/** Nova senha, aberta pelo link do e-mail (`codigo` vem do endereço). Link vencido ou usado: uma tela só. */
export function FormularioNovaSenha({ codigo }: { codigo: string | null }) {
  const { auth } = useServicos();
  const [etapa, setEtapa] = useState<'verificando' | 'nova' | 'link-invalido' | 'feito'>('verificando');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [aviso, setAviso] = useState<'nenhum' | 'senha' | 'falha'>('nenhum');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    let vivo = true;
    auth.validarLinkRecuperacao(codigo).then((r) => {
      if (vivo) setEtapa(r === 'valido' ? 'nova' : 'link-invalido');
    });
    return () => {
      vivo = false;
    };
  }, [auth, codigo]);

  const tamanhoOk = senha.length >= 12;
  const iguaisOk = senha.length > 0 && senha === senha2;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (carregando) return;
    if (!tamanhoOk || !iguaisOk) return setAviso('senha');
    setAviso('nenhum');
    setCarregando(true);
    const r = await auth.definirNovaSenha(senha);
    setCarregando(false);
    if (r.tipo === 'ok') setEtapa('feito');
    else if (r.tipo === 'invalido') setEtapa('link-invalido');
    else setAviso('falha');
  }

  const t = AUTH.recuperar;
  if (etapa === 'verificando') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="t0">
          <h1 id="t0" className="so-leitor">
            {t.novaTitulo}
          </h1>
          <p role="status" className="sem-margem">
            {t.verificando}
          </p>
        </section>
      </CascaAuth>
    );
  }
  if (etapa === 'link-invalido') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="t4">
          <h1 id="t4">{SEGURANCA.linkInvalido.titulo}</h1>
          <p className="lead">{SEGURANCA.linkInvalido.texto}</p>
          <a className="botao cheio" href="/recuperar-senha">
            {t.pedirNovo}
          </a>
        </section>
      </CascaAuth>
    );
  }
  if (etapa === 'feito') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="t5">
          <Alerta tipo="ok" titulo={t.feitoAviso}>
            {t.feitoTexto}
          </Alerta>
          <h1 id="t5" className="so-leitor">
            {t.feitoTitulo}
          </h1>
          <a className="botao cheio" href="/entrar">
            {t.irEntrar}
          </a>
        </section>
      </CascaAuth>
    );
  }
  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="t3">
        <h1 id="t3">{t.novaTitulo}</h1>
        <p className="lead">{t.novaLead}</p>
        {aviso === 'senha' ? <Alerta tipo="erro" titulo={AUTH.convite.erroSenha.titulo}>{AUTH.convite.erroSenha.texto}</Alerta> : null}
        {aviso === 'falha' ? <Alerta tipo="erro" titulo={AUTH.convite.falha.titulo}>{AUTH.convite.falha.texto}</Alerta> : null}
        <form onSubmit={salvar} noValidate>
          <CampoSenha id="nova" rotulo={t.novaSenha} valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda={t.novaSenhaAjuda} descritoPor="requisitos-nova">
            <div id="requisitos-nova">
              <Requisitos tamanhoOk={tamanhoOk} iguaisOk={iguaisOk} />
            </div>
          </CampoSenha>
          <div className="campo">
            <Rotulo id="nova2">{t.repita}</Rotulo>
            <input className="entrada" id="nova2" name="nova2" type="password" autoComplete="new-password" required value={senha2} onChange={(e) => setSenha2(e.target.value)} />
          </div>
          <BotaoEnvio carregando={carregando} textoCarregando={t.salvando}>
            {t.salvar}
          </BotaoEnvio>
        </form>
      </section>
    </CascaAuth>
  );
}
