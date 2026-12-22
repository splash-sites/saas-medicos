'use client';

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { diasAte } from '@/lib/datas';
import { useServicos } from '@/lib/servicos/contexto';
import type { ContaNaTela, ConviteLinha, DadosEquipe, MembroLinha } from '@/lib/tipos-equipe';
import { DESCRICAO_PAPEL, EQUIPE, ROTULO_PAPEL, SEGURANCA } from '@/lib/textos';
import { PAPEIS, type Papel } from '@/lib/validacao/comum';
import { Alerta, Esqueleto, Janela } from '../ui';

const EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Dialogo =
  | { tipo: 'convidar' }
  | { tipo: 'papeis'; membro: MembroLinha }
  | { tipo: 'desativar'; membro: MembroLinha }
  | { tipo: 'refazer'; membro: MembroLinha }
  | { tipo: 'cancelar'; convite: ConviteLinha };

type Falha = 'nenhuma' | 'ja' | 'ultimo' | 'limite' | 'falha';

/** O que cada janela pede à tela: fechar com aviso, ou tratar sessão vencida e item que sumiu. */
interface Retornos {
  concluir: (aviso: string, extra?: 'nao-entregue') => void;
  naoEncontrado: () => void;
  sessao: () => void;
  fechar: () => void;
}

/** Converte a recusa do servidor no que a janela mostra. Sessão vencida e "não encontrado" são tratados fora dela. */
function classificar(codigo: string, retornos: Retornos, conflito: Falha): Falha {
  switch (codigo) {
    case 'NAO_AUTENTICADO':
    case 'MFA_REQUERIDO':
      retornos.sessao();
      return 'nenhuma';
    case 'NAO_ENCONTRADO':
      retornos.naoEncontrado();
      return 'nenhuma';
    case 'LIMITE_EXCEDIDO':
      return 'limite';
    case 'CONFLITO':
      return conflito;
    default:
      return 'falha';
  }
}

function MensagemFalha({ falha }: { falha: Falha }) {
  if (falha === 'limite') return <Alerta tipo="erro" titulo={EQUIPE.convite.limite.titulo}>{EQUIPE.convite.limite.texto}</Alerta>;
  if (falha === 'falha') return <Alerta tipo="erro" titulo={EQUIPE.convite.falha.titulo}>{EQUIPE.convite.falha.texto}</Alerta>;
  return null;
}

function OpcoesPapeis({ selecionados, aoAlternar, prefixo, idPrimeiro }: { selecionados: Papel[]; aoAlternar: (p: Papel) => void; prefixo: string; idPrimeiro?: string }) {
  return (
    <>
      {PAPEIS.map((p) => (
        <label className="opcao" key={p}>
          <input
            type="checkbox"
            id={idPrimeiro && p === PAPEIS[0] ? idPrimeiro : undefined}
            name="papel"
            value={p}
            checked={selecionados.includes(p)}
            onChange={() => aoAlternar(p)}
            aria-labelledby={`${prefixo}-${p}-t`}
            aria-describedby={`${prefixo}-${p}-d`}
          />
          <span>
            <strong id={`${prefixo}-${p}-t`}>{ROTULO_PAPEL[p]}</strong>
            <span id={`${prefixo}-${p}-d`}>{DESCRICAO_PAPEL[p]}</span>
          </span>
        </label>
      ))}
    </>
  );
}

/** Marca ou desmarca um papel mantendo a ordem fixa (admin, médico, secretária, financeiro). */
function alternar(lista: Papel[], p: Papel): Papel[] {
  const marcado = lista.includes(p);
  return PAPEIS.filter((x) => (x === p ? !marcado : lista.includes(x)));
}

function Rodape({ idForm, rotuloVoltar, rotuloOk, rotuloOcupado, ocupado, perigo = false, desativado = false, aoVoltar }: { idForm: string; rotuloVoltar: string; rotuloOk: string; rotuloOcupado: string; ocupado: boolean; perigo?: boolean; desativado?: boolean; aoVoltar: () => void }) {
  return (
    <>
      <button type="button" className="botao secundario" onClick={aoVoltar}>
        {rotuloVoltar}
      </button>
      <button type="submit" form={idForm} className={`botao${perigo ? ' perigo' : ''}`} disabled={ocupado || desativado} aria-busy={ocupado || undefined}>
        {ocupado ? rotuloOcupado : rotuloOk}
      </button>
    </>
  );
}

interface PropsDialogo {
  aberta: boolean;
  retornos: Retornos;
}

function DialogoConvidar({ aberta, retornos }: PropsDialogo) {
  const { acoes } = useServicos();
  const id = useId();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [papeis, setPapeis] = useState<Papel[]>([]);
  const [erros, setErros] = useState<{ nome?: boolean; email?: boolean; papel?: boolean }>({});
  const [falha, setFalha] = useState<Falha>('nenhuma');
  const [ocupado, setOcupado] = useState(false);
  const t = EQUIPE.convite;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    const novos = { nome: nome.trim().length < 2, email: !EMAIL_SIMPLES.test(email.trim()), papel: papeis.length === 0 };
    setErros(novos);
    setFalha('nenhuma');
    if (novos.nome || novos.email || novos.papel) {
      // Quem usa leitor de tela precisa cair no primeiro campo com erro (o erro tem role="alert" e aria-describedby).
      const alvo = novos.nome ? `${id}-nome` : novos.email ? `${id}-email` : `${id}-p-${PAPEIS[0]}`;
      document.getElementById(alvo)?.focus();
      return;
    }
    setOcupado(true);
    const limpo = email.trim().toLowerCase();
    const r = await acoes.convidarMembro({ nome: nome.trim(), email: limpo, papeis });
    setOcupado(false);
    if (r.ok) {
      if (r.dados.entregue) retornos.concluir(t.enviado(limpo));
      else retornos.concluir('', 'nao-entregue');
      return;
    }
    if (r.erro.codigo === 'ENTRADA_INVALIDA') return setErros({ email: true });
    setFalha(classificar(r.erro.codigo, retornos, 'ja'));
  }

  return (
    <Janela
      aberta={aberta}
      aoFechar={retornos.fechar}
      titulo={t.titulo}
      rodape={<Rodape idForm={`${id}-f`} rotuloVoltar={t.cancelar} rotuloOk={t.enviar} rotuloOcupado={t.enviando} ocupado={ocupado} aoVoltar={retornos.fechar} />}
    >
      <form id={`${id}-f`} onSubmit={enviar} noValidate>
        <p className="ajuda mb-4">{t.ajuda}</p>
        {falha === 'ja' ? <Alerta tipo="erro" titulo={t.ja.titulo}>{t.ja.texto}</Alerta> : <MensagemFalha falha={falha} />}
        <div className="campo">
          <label className="rotulo" htmlFor={`${id}-nome`}>
            {t.nome}
          </label>
          <input className="entrada" id={`${id}-nome`} data-foco-inicial autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={erros.nome || undefined} aria-describedby={erros.nome ? `${id}-nome-e` : undefined} />
          {erros.nome ? (
            <p className="erro-campo" role="alert" id={`${id}-nome-e`}>
              {t.nomeErro}
            </p>
          ) : null}
        </div>
        <div className="campo">
          <label className="rotulo" htmlFor={`${id}-email`}>
            {t.email}
          </label>
          <input
            className="entrada"
            id={`${id}-email`}
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={erros.email || undefined}
            aria-describedby={erros.email ? `${id}-email-e` : undefined}
          />
          {erros.email ? (
            <p className="erro-campo" role="alert" id={`${id}-email-e`}>
              {t.emailErro}
            </p>
          ) : null}
        </div>
        <fieldset aria-describedby={erros.papel ? `${id}-papel-e` : undefined}>
          <legend>{t.papeis}</legend>
          <OpcoesPapeis selecionados={papeis} aoAlternar={(p) => setPapeis((l) => alternar(l, p))} prefixo={`${id}-p`} idPrimeiro={`${id}-p-${PAPEIS[0]}`} />
          {erros.papel ? (
            <p className="erro-campo" role="alert" id={`${id}-papel-e`}>
              {t.papelErro}
            </p>
          ) : null}
        </fieldset>
      </form>
    </Janela>
  );
}

function DialogoPapeis({ aberta, retornos, membro, ultimoAdmin }: PropsDialogo & { membro: MembroLinha; ultimoAdmin: boolean }) {
  const { acoes } = useServicos();
  const id = useId();
  const [papeis, setPapeis] = useState<Papel[]>(membro.papeis);
  const [semPapel, setSemPapel] = useState(false);
  const [falha, setFalha] = useState<Falha>('nenhuma');
  const [ocupado, setOcupado] = useState(false);
  const t = EQUIPE.papeis;
  const nome = membro.nome ?? EQUIPE.semNome;
  // O banco recusa deixar o consultório sem administrador; a tela avisa antes e segura o botão.
  const tirandoUltimo = ultimoAdmin && !papeis.includes('admin');

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado || tirandoUltimo) return;
    if (papeis.length === 0) return setSemPapel(true);
    setSemPapel(false);
    setFalha('nenhuma');
    setOcupado(true);
    const r = await acoes.mudarPapel({ membroId: membro.id, papeis });
    setOcupado(false);
    if (r.ok) return retornos.concluir(t.salvo);
    setFalha(classificar(r.erro.codigo, retornos, 'ultimo'));
  }

  return (
    <Janela
      aberta={aberta}
      aoFechar={retornos.fechar}
      titulo={t.titulo(nome)}
      rodape={<Rodape idForm={`${id}-f`} rotuloVoltar={EQUIPE.convite.cancelar} rotuloOk={t.salvar} rotuloOcupado={t.salvando} ocupado={ocupado} desativado={tirandoUltimo} aoVoltar={retornos.fechar} />}
    >
      <form id={`${id}-f`} onSubmit={salvar} noValidate>
        {ultimoAdmin || falha === 'ultimo' ? <Alerta tipo="aviso" titulo={t.ultimo.titulo}>{t.ultimo.texto}</Alerta> : null}
        <MensagemFalha falha={falha} />
        <fieldset>
          <legend>{t.legenda}</legend>
          <OpcoesPapeis selecionados={papeis} aoAlternar={(p) => setPapeis((l) => alternar(l, p))} prefixo={`${id}-p`} />
          {semPapel ? <p className="erro-campo">{t.nenhum}</p> : null}
        </fieldset>
        <p className="ajuda">{t.nota}</p>
      </form>
    </Janela>
  );
}

function DialogoDesativar({ aberta, retornos, membro, ultimoAdmin }: PropsDialogo & { membro: MembroLinha; ultimoAdmin: boolean }) {
  const { acoes } = useServicos();
  const id = useId();
  const [falha, setFalha] = useState<Falha>('nenhuma');
  const [ocupado, setOcupado] = useState(false);
  const t = EQUIPE.desativar;
  const bloqueado = ultimoAdmin || falha === 'ultimo';

  async function desativar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado || ultimoAdmin) return;
    setFalha('nenhuma');
    setOcupado(true);
    const r = await acoes.desativarMembro({ membroId: membro.id });
    setOcupado(false);
    if (r.ok) return retornos.concluir(t.feito);
    setFalha(classificar(r.erro.codigo, retornos, 'ultimo'));
  }

  return (
    <Janela
      aberta={aberta}
      aoFechar={retornos.fechar}
      titulo={t.titulo(membro.nome ?? EQUIPE.semNome)}
      rodape={<Rodape idForm={`${id}-f`} rotuloVoltar={EQUIPE.convite.cancelar} rotuloOk={t.botao} rotuloOcupado={t.desativando} ocupado={ocupado} perigo desativado={bloqueado} aoVoltar={retornos.fechar} />}
    >
      <form id={`${id}-f`} onSubmit={desativar}>
        {bloqueado ? <Alerta tipo="aviso" titulo={t.ultimo.titulo}>{t.ultimo.texto}</Alerta> : <p>{t.texto}</p>}
        <MensagemFalha falha={falha} />
      </form>
    </Janela>
  );
}

function DialogoRefazer({ aberta, retornos, membro }: PropsDialogo & { membro: MembroLinha }) {
  const { acoes } = useServicos();
  const id = useId();
  const [falha, setFalha] = useState<Falha>('nenhuma');
  const [ocupado, setOcupado] = useState(false);
  const t = EQUIPE.refazer;

  async function registrar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    setFalha('nenhuma');
    setOcupado(true);
    const r = await acoes.refazerDoisFatores({ membroId: membro.id });
    setOcupado(false);
    if (r.ok) return retornos.concluir(t.feito);
    setFalha(classificar(r.erro.codigo, retornos, 'falha'));
  }

  return (
    <Janela
      aberta={aberta}
      aoFechar={retornos.fechar}
      titulo={t.titulo(membro.nome ?? EQUIPE.semNome)}
      rodape={<Rodape idForm={`${id}-f`} rotuloVoltar={EQUIPE.convite.cancelar} rotuloOk={t.botao} rotuloOcupado={t.registrando} ocupado={ocupado} aoVoltar={retornos.fechar} />}
    >
      <form id={`${id}-f`} onSubmit={registrar}>
        <MensagemFalha falha={falha} />
        <p>{t.texto}</p>
      </form>
    </Janela>
  );
}

function DialogoCancelar({ aberta, retornos, convite }: PropsDialogo & { convite: ConviteLinha }) {
  const { acoes } = useServicos();
  const id = useId();
  const [falha, setFalha] = useState<Falha>('nenhuma');
  const [ocupado, setOcupado] = useState(false);
  const t = EQUIPE.cancelarConvite;

  async function cancelar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    setFalha('nenhuma');
    setOcupado(true);
    const r = await acoes.revogarConvite({ conviteId: convite.id });
    setOcupado(false);
    if (r.ok) return retornos.concluir(t.feito);
    setFalha(classificar(r.erro.codigo, retornos, 'falha'));
  }

  return (
    <Janela
      aberta={aberta}
      aoFechar={retornos.fechar}
      titulo={t.titulo}
      rodape={<Rodape idForm={`${id}-f`} rotuloVoltar={t.voltar} rotuloOk={t.botao} rotuloOcupado={t.cancelando} ocupado={ocupado} perigo aoVoltar={retornos.fechar} />}
    >
      <form id={`${id}-f`} onSubmit={cancelar}>
        <MensagemFalha falha={falha} />
        <p>
          {t.antes} <strong>{convite.email}</strong> {t.depois}
        </p>
      </form>
    </Janela>
  );
}

function BotaoAcao({ rotulo, rotuloAcessivel, aoClicar }: { rotulo: string; rotuloAcessivel: string; aoClicar: () => void }) {
  return (
    <button type="button" className="botao texto" aria-label={rotuloAcessivel} onClick={aoClicar}>
      {rotulo}
    </button>
  );
}

function Etiquetas({ papeis }: { papeis: Papel[] }) {
  return (
    <span className="papeis">
      {papeis.map((p) => (
        <span key={p} className="etiqueta papel">
          {ROTULO_PAPEL[p]}
        </span>
      ))}
    </span>
  );
}

function Linha({ children }: { children: ReactNode }) {
  return <tr>{children}</tr>;
}

/** Tela da equipe (só administrador): lista, convidar, mudar papéis, desativar, refazer o código e cancelar convite. */
export function TelaEquipe({ conta, dados }: { conta: ContaNaTela; dados: DadosEquipe }) {
  const router = useRouter();
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [aberto, setAberto] = useState(false);
  const [abertura, setAbertura] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [naoEntregue, setNaoEntregue] = useState(false);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  const adminsAtivos = dados.membros.filter((m) => m.ativo && m.papeis.includes('admin'));
  const ehUltimoAdmin = (m: MembroLinha) => adminsAtivos.length === 1 && adminsAtivos[0]?.id === m.id;

  const ativos = dados.membros.filter((m) => m.ativo);
  const desativados = dados.membros.filter((m) => !m.ativo);
  const total = dados.membros.length + dados.convites.length;
  const soVoce = dados.membros.length === 1 && dados.convites.length === 0;

  function abrir(d: Dialogo) {
    setDialogo(d);
    setAbertura((n) => n + 1);
    setAberto(true);
  }

  const retornos: Retornos = {
    fechar: () => setAberto(false),
    concluir: (mensagem, extra) => {
      setAberto(false);
      if (extra === 'nao-entregue') setNaoEntregue(true);
      else {
        setNaoEntregue(false);
        setAviso(mensagem);
      }
      router.refresh();
    },
    naoEncontrado: () => {
      setAberto(false);
      setAviso(EQUIPE.geral.naoEncontrado);
      router.refresh();
    },
    sessao: () => router.replace('/entrar?sessao=encerrada'),
  };

  const t = EQUIPE;
  const botaoConvidar = (
    <button type="button" className="botao" onClick={() => abrir({ tipo: 'convidar' })}>
      {t.convidar}
    </button>
  );

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>{t.titulo}</h1>
          <p>{t.lead(conta.consultorio.nome)}</p>
        </div>
        {botaoConvidar}
      </div>

      {naoEntregue ? (
        <Alerta tipo="aviso" titulo={t.convite.naoEntregue.titulo}>
          {t.convite.naoEntregue.texto}
        </Alerta>
      ) : null}

      {soVoce ? (
        <section className="painel-cartao vazio" aria-labelledby="t-vazio">
          <div className="desenho" aria-hidden="true">
            &#9786;
          </div>
          <h2 id="t-vazio" className="titulo-cartao">
            {t.vazioTitulo}
          </h2>
          <p>{t.vazioTexto}</p>
          {botaoConvidar}
        </section>
      ) : (
        <>
          <div className="tabela-caixa">
            <table>
              <caption>{t.legenda(total)}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.colunas.nome}</th>
                  <th scope="col">{t.colunas.papeis}</th>
                  <th scope="col">{t.colunas.situacao}</th>
                  <th scope="col">
                    <span className="so-leitor">{t.colunas.acoes}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ativos.map((m) => {
                  const nome = m.nome ?? t.semNome;
                  return (
                    <Linha key={m.id}>
                      <td className="cel-nome">
                        <strong>{nome}</strong>
                        {m.euMesmo ? ` ${t.voce}` : ''}
                        {m.email ? <span className="sub">{m.email}</span> : null}
                      </td>
                      <td data-rotulo={t.colunas.papeis}>
                        <Etiquetas papeis={m.papeis} />
                      </td>
                      <td data-rotulo={t.colunas.situacao}>
                        <span className="etiqueta ok">{t.situacao.ativo}</span>
                        {m.refazer2faEm ? <span className="etiqueta aviso">{t.refazerPedido}</span> : null}
                      </td>
                      <td>
                        <div className="acoes-linha">
                          <BotaoAcao rotulo={t.acoes.mudar} rotuloAcessivel={t.acoes.mudarDe(nome)} aoClicar={() => abrir({ tipo: 'papeis', membro: m })} />
                          {m.euMesmo ? null : <BotaoAcao rotulo={t.acoes.refazer} rotuloAcessivel={t.acoes.refazerDe(nome)} aoClicar={() => abrir({ tipo: 'refazer', membro: m })} />}
                          <BotaoAcao rotulo={t.acoes.desativar} rotuloAcessivel={t.acoes.desativarNome(nome)} aoClicar={() => abrir({ tipo: 'desativar', membro: m })} />
                        </div>
                      </td>
                    </Linha>
                  );
                })}
                {dados.convites.map((c) => (
                  <Linha key={c.id}>
                    <td className="cel-nome">
                      <strong>{c.nome ?? c.email}</strong>
                      {c.nome ? <span className="sub">{c.email}</span> : null}
                      <span className="sub">{t.venceEm(diasAte(c.expiraEm, dados.agora))}</span>
                    </td>
                    <td data-rotulo={t.colunas.papeis}>
                      <Etiquetas papeis={c.papeis} />
                    </td>
                    <td data-rotulo={t.colunas.situacao}>
                      <span className="etiqueta aviso">{t.situacao.pendente}</span>
                    </td>
                    <td>
                      <div className="acoes-linha">
                        <BotaoAcao rotulo={t.acoes.cancelar} rotuloAcessivel={t.acoes.cancelarDe(c.email)} aoClicar={() => abrir({ tipo: 'cancelar', convite: c })} />
                      </div>
                    </td>
                  </Linha>
                ))}
                {desativados.map((m) => (
                  <Linha key={m.id}>
                    <td className="cel-nome">
                      <strong>{m.nome ?? t.semNome}</strong>
                      {m.email ? <span className="sub">{m.email}</span> : null}
                    </td>
                    <td data-rotulo={t.colunas.papeis}>
                      <Etiquetas papeis={m.papeis} />
                    </td>
                    <td data-rotulo={t.colunas.situacao}>
                      <span className="etiqueta neutra">{t.situacao.desativado}</span>
                    </td>
                    <td>
                      <div className="acoes-linha">
                        <span className="ajuda sem-margem">{t.semAcesso}</span>
                      </div>
                    </td>
                  </Linha>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ajuda mt-3">{t.nota}</p>
        </>
      )}

      {dialogo?.tipo === 'convidar' ? <DialogoConvidar key={abertura} aberta={aberto} retornos={retornos} /> : null}
      {dialogo?.tipo === 'papeis' ? <DialogoPapeis key={abertura} aberta={aberto} retornos={retornos} membro={dialogo.membro} ultimoAdmin={ehUltimoAdmin(dialogo.membro)} /> : null}
      {dialogo?.tipo === 'desativar' ? <DialogoDesativar key={abertura} aberta={aberto} retornos={retornos} membro={dialogo.membro} ultimoAdmin={ehUltimoAdmin(dialogo.membro)} /> : null}
      {dialogo?.tipo === 'refazer' ? <DialogoRefazer key={abertura} aberta={aberto} retornos={retornos} membro={dialogo.membro} /> : null}
      {dialogo?.tipo === 'cancelar' ? <DialogoCancelar key={abertura} aberta={aberto} retornos={retornos} convite={dialogo.convite} /> : null}

      {aviso ? (
        <div className="toast" role="status">
          {aviso}
        </div>
      ) : null}
    </>
  );
}

/** Carregando: esqueleto da tabela (usado pelo `loading.tsx`). */
export function EsqueletoEquipe() {
  return (
    <div>
      <div className="cabecalho-pagina">
        <div>
          <h1>{EQUIPE.titulo}</h1>
        </div>
      </div>
      <div className="tabela-caixa" role="status">
        <span className="so-leitor">{EQUIPE.carregando}</span>
        <div className="caixa-esqueleto">
          <Esqueleto className="linha-tabela" />
          <Esqueleto className="linha-tabela" />
          <Esqueleto className="linha-tabela" />
          <Esqueleto />
        </div>
      </div>
    </div>
  );
}

/** Erro ao carregar a equipe: mensagem fixa e "Tentar de novo" (sem detalhe técnico). */
export function ErroCargaEquipe() {
  const router = useRouter();
  const [tentando, setTentando] = useState(false);
  return (
    <div>
      <div className="cabecalho-pagina">
        <div>
          <h1>{EQUIPE.titulo}</h1>
        </div>
      </div>
      <Alerta tipo="erro" titulo={EQUIPE.erroCarga.titulo}>
        {EQUIPE.erroCarga.texto}
      </Alerta>
      <button
        type="button"
        className="botao secundario"
        aria-busy={tentando || undefined}
        onClick={() => {
          setTentando(true);
          router.refresh();
          setTimeout(() => setTentando(false), 1500);
        }}
      >
        {EQUIPE.tentar}
      </button>
    </div>
  );
}

/** Quem não é administrador e abre o endereço da equipe. */
export function SemPermissaoEquipe() {
  return (
    <div>
      <h1>{EQUIPE.titulo}</h1>
      <Alerta tipo="aviso" titulo={SEGURANCA.semPermissao.titulo}>
        {SEGURANCA.semPermissao.texto}
      </Alerta>
      <a className="botao secundario" href="/">
        {EQUIPE.voltarInicio}
      </a>
    </div>
  );
}
