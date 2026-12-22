import type { ContaNaTela } from '@/lib/tipos-equipe';
import { PAINEL, ROTULO_PAPEL } from '@/lib/textos';

/** Esqueleto do painel: sua conta, atalho da equipe (só admin) e o aviso de que os módulos chegam depois. */
export function PainelInicio({ conta }: { conta: ContaNaTela }) {
  const eAdmin = conta.papeis.includes('admin');
  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>{PAINEL.inicio}</h1>
          <p>{conta.consultorio.nome}</p>
        </div>
      </div>
      <div className="grade">
        <section className="painel-cartao" aria-labelledby="c-conta">
          <h2 id="c-conta" className="titulo-cartao">
            {PAINEL.suaConta}
          </h2>
          <p className="mb-3">
            <strong>{PAINEL.papeisNeste}</strong>
            <br />
            <span className="papeis">
              {conta.papeis.map((p) => (
                <span key={p} className="etiqueta papel">
                  {ROTULO_PAPEL[p]}
                </span>
              ))}
            </span>
          </p>
          <p className="sem-margem">
            <strong>{PAINEL.codigoSeguranca}</strong> <span className="etiqueta ok">{PAINEL.ativado}</span>
          </p>
        </section>
        {eAdmin ? (
          <section className="painel-cartao" aria-labelledby="c-eq">
            <h2 id="c-eq" className="titulo-cartao">
              {PAINEL.montarEquipe}
            </h2>
            <p>{PAINEL.montarEquipeTexto}</p>
            <a className="botao" href="/equipe">
              {PAINEL.irEquipe}
            </a>
          </section>
        ) : null}
      </div>
      <section className="painel-cartao vazio" aria-labelledby="c-vazio">
        <div className="desenho" aria-hidden="true">
          &#9685;
        </div>
        <h2 id="c-vazio" className="titulo-cartao">
          {PAINEL.prontoTitulo}
        </h2>
        <p>{eAdmin ? PAINEL.prontoTexto : PAINEL.prontoTextoSemEquipe}</p>
      </section>
    </>
  );
}
