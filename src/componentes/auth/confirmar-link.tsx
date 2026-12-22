'use client';

import { useState, type FormEvent } from 'react';
import { AUTH } from '@/lib/textos';
import { DESTINO_LINK_FALHA } from '@/lib/validacao/link-auth';
import { Alerta, BotaoEnvio, CascaAuth } from '../ui';

/**
 * Botão "Continuar" do link do e-mail. O `#` (token do convite) nunca sai do navegador: ele é somado ao destino aqui.
 * Resposta fora do esperado (rede, 4xx) vira a mesma tela de aviso, sem detalhe.
 */
export function ConfirmarLink({ tokenHash, tipo, buscar = fetch, ir = (url: string) => window.location.assign(url) }: {
  tokenHash: string;
  tipo: 'invite' | 'recovery';
  buscar?: typeof fetch;
  ir?: (url: string) => void;
}) {
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const t = AUTH.confirmar;

  async function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (carregando) return;
    setCarregando(true);
    setFalhou(false);
    try {
      const r = await buscar('/auth/confirmar/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token_hash: tokenHash, type: tipo }),
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      const corpo = (await r.json()) as { destino?: string };
      if (!r.ok || typeof corpo.destino !== 'string' || !corpo.destino.startsWith('/') || corpo.destino.startsWith('//')) throw new Error('resposta');
      ir(corpo.destino + (corpo.destino === '/convite' ? window.location.hash : ''));
    } catch {
      setFalhou(true);
      setCarregando(false);
    }
  }

  return (
    <CascaAuth legal>
      <section className="cartao" aria-labelledby="t-conf">
        <h1 id="t-conf">{tipo === 'invite' ? t.tituloConvite : t.tituloSenha}</h1>
        <p className="lead">{t.texto}</p>
        {falhou ? (
          <Alerta tipo="erro" titulo={t.falha.titulo}>
            {t.falha.texto}
          </Alerta>
        ) : null}
        <form onSubmit={continuar} noValidate>
          <BotaoEnvio carregando={carregando} textoCarregando={t.confirmando}>
            {t.continuar}
          </BotaoEnvio>
        </form>
        <p className="centro mt-5 sem-margem">
          <a className="link-solto" href={DESTINO_LINK_FALHA[tipo] === '/nova-senha' ? '/recuperar-senha' : '/entrar'}>
            {t.cancelar}
          </a>
        </p>
      </section>
    </CascaAuth>
  );
}
