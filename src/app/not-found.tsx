import { SEGURANCA } from '@/lib/textos';
import { CascaAuth } from '@/componentes/ui';

/** "Não encontrado" único: recurso de outro consultório e recurso que não existe dão a MESMA resposta. */
export default function NaoEncontrada() {
  return (
    <CascaAuth>
      <section className="cartao" aria-labelledby="titulo">
        <h1 id="titulo">{SEGURANCA.naoEncontrado.titulo}</h1>
        <p className="lead">{SEGURANCA.naoEncontrado.texto}</p>
        <a className="botao secundario cheio" href="/">
          Ir para o início
        </a>
      </section>
    </CascaAuth>
  );
}
