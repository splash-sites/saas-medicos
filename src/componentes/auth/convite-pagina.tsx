'use client';

import { useEffect, useState } from 'react';
import { tokenConvite } from '@/lib/validacao/comum';
import { AUTH } from '@/lib/textos';
import { CascaAuth } from '../ui';
import { FluxoConvite, type DadosConvite } from './convite';

type Estado = { tipo: 'carregando' } | { tipo: 'pronto'; token: string; convite: DadosConvite | null; existente: boolean } | { tipo: 'invalido' };

/**
 * O token do convite vive no `#` do endereço: o navegador nunca o envia em GET, então ele não aparece em log
 * de servidor, de CDN nem em Referer. Esta página o lê, o apaga da barra de endereços e o manda por POST
 * para a consulta pública. Qualquer problema (token ruim, vencido, usado, limite) vira a mesma tela.
 */
export function PaginaConviteCliente({ buscar = fetch }: { buscar?: typeof fetch }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  useEffect(() => {
    let vivo = true;
    const token = window.location.hash.slice(1);
    const existente = new URLSearchParams(window.location.search).get('existente') === '1';
    // Tira o token da barra de endereços (histórico, captura de tela, "copiar link").
    window.history.replaceState(null, '', window.location.pathname + (existente ? '?existente=1' : ''));
    if (!tokenConvite.safeParse(token).success) {
      setEstado({ tipo: 'invalido' });
      return;
    }
    buscar('/api/convite/consultar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
      .then(async (r) => {
        const corpo = (await r.json()) as { convite?: DadosConvite | null };
        if (!vivo) return;
        setEstado(r.ok && corpo.convite ? { tipo: 'pronto', token, convite: corpo.convite, existente } : { tipo: 'invalido' });
      })
      .catch(() => vivo && setEstado({ tipo: 'invalido' }));
    return () => {
      vivo = false;
    };
  }, [buscar]);

  if (estado.tipo === 'carregando') {
    return (
      <CascaAuth legal>
        <section className="cartao" aria-labelledby="t-conv">
          <h1 id="t-conv" className="so-leitor">
            {AUTH.convite.tituloGenerico}
          </h1>
          <p role="status" className="sem-margem">
            {AUTH.convite.carregandoConvite}
          </p>
        </section>
      </CascaAuth>
    );
  }
  if (estado.tipo === 'invalido') return <FluxoConvite token="" tokenValido={false} />;
  return <FluxoConvite token={estado.token} convite={estado.convite} existente={estado.existente} />;
}
