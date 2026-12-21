'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useServicos } from '@/lib/servicos/contexto';
import type { ConsultorioResumo } from '@/lib/tipos-equipe';
import { CONSULTORIO, rotuloPapeis } from '@/lib/textos';
import { Alerta, CascaAuth, Esqueleto } from './ui';

type Estado = 'lista' | 'carregando' | 'erro';

/** Hook compartilhado com o seletor do topo: troca o consultório ativo e recarrega a página. */
export function useTrocarConsultorio() {
  const { acoes } = useServicos();
  const router = useRouter();
  return useCallback(
    async (consultorioId: string): Promise<boolean> => {
      const r = await acoes.trocarConsultorioAtivo({ consultorioId });
      if (r.ok) {
        router.replace('/');
        router.refresh();
        return true;
      }
      if (r.erro.codigo === 'NAO_AUTENTICADO' || r.erro.codigo === 'MFA_REQUERIDO') router.replace('/entrar?sessao=encerrada');
      return false;
    },
    [acoes, router],
  );
}

/**
 * Escolher consultório. Com um só, abre direto (o cookie do consultório ativo é gravado pela ação);
 * com nenhum, explica; com mais de um, lista. A troca depois de entrar é o seletor do topo.
 */
export function EscolherConsultorio({ consultorios }: { consultorios: ConsultorioResumo[] }) {
  const { auth } = useServicos();
  const router = useRouter();
  const trocar = useTrocarConsultorio();
  const [estado, setEstado] = useState<Estado>(consultorios.length === 1 ? 'carregando' : 'lista');
  const [ultimo, setUltimo] = useState<string | null>(consultorios.length === 1 ? (consultorios[0]?.id ?? null) : null);
  const automatico = useRef(false);

  const abrir = useCallback(
    async (id: string) => {
      setUltimo(id);
      setEstado('carregando');
      const ok = await trocar(id);
      if (!ok) setEstado('erro');
    },
    [trocar],
  );

  useEffect(() => {
    const unico = consultorios.length === 1 ? consultorios[0] : undefined;
    if (unico && !automatico.current) {
      automatico.current = true;
      void abrir(unico.id);
    }
  }, [consultorios, abrir]);

  async function sair() {
    await auth.sair();
    router.replace('/entrar');
  }

  const t = CONSULTORIO;
  const nenhum = consultorios.length === 0;
  return (
    <CascaAuth>
      <section className="cartao" aria-labelledby="titulo">
        <h1 id="titulo">{nenhum ? t.nenhumTitulo : t.titulo}</h1>
        <p className="lead">{nenhum ? t.nenhumLead : consultorios.length > 1 ? t.lead : t.abrindo}</p>
        {estado === 'carregando' ? (
          <div role="status" aria-label={t.carregando}>
            <Esqueleto className="alto" />
            <Esqueleto className="alto" />
            <span className="so-leitor">{t.carregando}</span>
          </div>
        ) : null}
        {estado === 'erro' ? (
          <div>
            <Alerta tipo="erro" titulo={t.erroTrocar.titulo}>
              {t.erroTrocar.texto}
            </Alerta>
            <button type="button" className="botao secundario cheio" onClick={() => ultimo && abrir(ultimo)}>
              {t.tentar}
            </button>
          </div>
        ) : null}
        {estado === 'lista' && consultorios.length > 1 ? (
          <>
            <ul className="lista-consultorios" aria-label={t.lista}>
              {consultorios.map((c) => (
                <li key={c.id}>
                  <button type="button" className="item-consultorio" onClick={() => abrir(c.id)}>
                    <span className="inicial" aria-hidden="true">
                      {c.nome.charAt(0).toUpperCase()}
                    </span>
                    <span>
                      <span className="nome">{c.nome}</span>
                      <span className="meta">
                        {t.papel} {rotuloPapeis(c.papeis)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="ajuda">{t.nota}</p>
          </>
        ) : null}
        <p className="mt-5 sem-margem">
          <button type="button" className="botao texto" onClick={sair}>
            {t.sair}
          </button>
        </p>
      </section>
    </CascaAuth>
  );
}
