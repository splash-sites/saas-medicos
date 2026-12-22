'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useServicos } from '@/lib/servicos/contexto';
import { AUTH, SEGURANCA } from '@/lib/textos';
import { Alerta, BotaoEnvio, CampoSenha, CascaAuth, Rotulo } from '../ui';

type Estado = 'normal' | 'carregando' | 'erro' | 'bloqueio';

export function FormularioEntrar({ sessaoEncerrada = false }: { sessaoEncerrada?: boolean }) {
  const { auth } = useServicos();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [estado, setEstado] = useState<Estado>('normal');

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (estado === 'carregando') return;
    if (!email.trim() || !senha) {
      setEstado('erro');
      return;
    }
    setEstado('carregando');
    const r = await auth.entrar(email.trim().toLowerCase(), senha);
    if (r.tipo === 'ok') {
      router.replace(r.proximo === 'codigo' ? '/2fa' : '/2fa/configurar');
      return;
    }
    setEstado(r.tipo === 'limite' ? 'bloqueio' : 'erro');
  }

  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="titulo">
        <h1 id="titulo">{AUTH.entrar.titulo}</h1>
        <p className="lead">{AUTH.entrar.lead}</p>
        {estado === 'erro' ? <Alerta tipo="erro" titulo={SEGURANCA.loginFalhou.titulo}>{SEGURANCA.loginFalhou.texto}</Alerta> : null}
        {estado === 'bloqueio' ? <Alerta tipo="aviso" titulo={SEGURANCA.bloqueio.titulo}>{SEGURANCA.bloqueio.texto}</Alerta> : null}
        {sessaoEncerrada && estado === 'normal' ? (
          <Alerta tipo="info" titulo={SEGURANCA.sessaoEncerrada.titulo}>
            {SEGURANCA.sessaoEncerrada.texto}
          </Alerta>
        ) : null}
        <form onSubmit={enviar} noValidate>
          <div className="campo">
            <Rotulo id="email">{AUTH.campos.email}</Rotulo>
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
            />
          </div>
          <CampoSenha id="senha" rotulo={AUTH.campos.senha} valor={senha} aoMudar={setSenha} autoComplete="current-password" />
          <BotaoEnvio carregando={estado === 'carregando'} textoCarregando={AUTH.campos.entrando}>
            {AUTH.campos.entrar}
          </BotaoEnvio>
          <p className="centro mt-5 sem-margem">
            <a className="link-solto" href="/recuperar-senha">{AUTH.entrar.esqueci}</a>
          </p>
        </form>
      </section>
      <p className="auth-rodape">{AUTH.entrar.rodape}</p>
    </CascaAuth>
  );
}
