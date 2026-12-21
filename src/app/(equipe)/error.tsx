'use client';

import { ERRO_PAGINA } from '@/lib/textos';
import { Alerta, CascaAuth } from '@/componentes/ui';

/** Falha ao carregar uma página da equipe: mensagem fixa (nada de detalhe técnico) e nova tentativa. */
export default function ErroEquipe({ reset }: { error: Error; reset: () => void }) {
  return (
    <CascaAuth>
      <section className="cartao" aria-labelledby="titulo">
        <h1 id="titulo" className="so-leitor">
          Erro
        </h1>
        <Alerta tipo="erro" titulo={ERRO_PAGINA.titulo}>
          {ERRO_PAGINA.texto}
        </Alerta>
        <button type="button" className="botao secundario cheio" onClick={reset}>
          {ERRO_PAGINA.tentar}
        </button>
      </section>
    </CascaAuth>
  );
}
