'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useServicos } from '@/lib/servicos/contexto';
import type { ContaNaTela } from '@/lib/tipos-equipe';
import { LINKS_LEGAIS, PAINEL, rotuloPapeis } from '@/lib/textos';
import { useTrocarConsultorio } from './consultorio';
import { Marca } from './ui';

function iniciais(nome: string): string {
  const partes = nome.replace(/^(dr|dra)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? `${partes[0]!.charAt(0)}${partes[partes.length - 1]!.charAt(0)}` : (partes[0] ?? '?').slice(0, 2);
  return letras.toUpperCase();
}

/** Menu suspenso: fecha com Esc (devolvendo o foco ao botão) e ao clicar fora. */
function Suspenso({ botao, rotuloMenu, direita = false, children }: { botao: (p: { aberto: boolean; alternar: () => void; ref: React.RefObject<HTMLButtonElement | null> }) => ReactNode; rotuloMenu?: string; direita?: boolean; children: (fechar: () => void) => ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAberto(false);
        botaoRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);
  return (
    <div className={`seletor${direita ? ' direita' : ''}`} ref={raiz}>
      {botao({ aberto, alternar: () => setAberto((a) => !a), ref: botaoRef })}
      {aberto ? (
        <div className="seletor-menu" role="group" aria-label={rotuloMenu}>
          {children(() => setAberto(false))}
        </div>
      ) : null}
    </div>
  );
}

function SeletorConsultorio({ conta }: { conta: ContaNaTela }) {
  const trocar = useTrocarConsultorio();
  const [falha, setFalha] = useState(false);
  const { consultorio, consultorios } = conta;
  return (
    <>
      <Suspenso
        rotuloMenu={PAINEL.trocar}
        botao={({ aberto, alternar, ref }) => (
          <button ref={ref} type="button" aria-expanded={aberto} aria-haspopup="true" aria-label={PAINEL.consultorioAtivo(consultorio.nome)} onClick={alternar}>
            <span className="inicial pequena" aria-hidden="true">
              {consultorio.nome.charAt(0).toUpperCase()}
            </span>
            <span className="corta">{consultorio.nome}</span> <span aria-hidden="true">&#9662;</span>
          </button>
        )}
      >
        {(fechar) => (
          <>
            <p className="cab">{PAINEL.trocar}</p>
            {consultorios.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-current={c.id === consultorio.id ? 'true' : undefined}
                onClick={async () => {
                  fechar();
                  if (c.id === consultorio.id) return;
                  setFalha(!(await trocar(c.id)));
                }}
              >
                {c.nome} {c.id === consultorio.id ? <span className="etiqueta papel">{PAINEL.ativo}</span> : null}
              </button>
            ))}
          </>
        )}
      </Suspenso>
      {falha ? (
        <span role="alert" className="etiqueta aviso">
          {PAINEL.falhaTrocar}
        </span>
      ) : null}
    </>
  );
}

function MenuConta({ conta }: { conta: ContaNaTela }) {
  const { auth } = useServicos();
  const router = useRouter();
  async function sair() {
    await auth.sair();
    router.replace('/entrar');
  }
  return (
    <Suspenso
      direita
      rotuloMenu="Conta"
      botao={({ aberto, alternar, ref }) => (
        <button ref={ref} type="button" aria-expanded={aberto} aria-haspopup="true" onClick={alternar}>
          <span className="inicial pequena redonda" aria-hidden="true">
            {iniciais(conta.nome)}
          </span>
          <span className="corta oculta-celular">{conta.nome}</span> <span aria-hidden="true">&#9662;</span>
          <span className="so-leitor">{PAINEL.contaDe(conta.nome)}</span>
        </button>
      )}
    >
      {() => (
        <>
          <p className="cab">
            <strong>{conta.nome}</strong>
            <br />
            {conta.email}
            <br />
            {rotuloPapeis(conta.papeis)}
          </p>
          <a href={LINKS_LEGAIS.privacidade.href}>{LINKS_LEGAIS.privacidade.rotulo}</a>
          <a href={LINKS_LEGAIS.termos.href}>{LINKS_LEGAIS.termos.rotulo}</a>
          <button type="button" onClick={sair}>
            {PAINEL.sair}
          </button>
        </>
      )}
    </Suspenso>
  );
}

/**
 * Estrutura das páginas com menu: lateral (gaveta no celular), topo com consultório e conta, conteúdo.
 * "Equipe" só aparece para administrador; os módulos futuros ficam desativados com "Em breve".
 */
export function CascaPainel({ conta, children, atual: forcada }: { conta: ContaNaTela; children: ReactNode; atual?: 'inicio' | 'equipe' }) {
  const caminho = usePathname();
  const atual = forcada ?? (caminho?.startsWith('/equipe') ? 'equipe' : 'inicio');
  const [aberta, setAberta] = useState(false);
  const [movel, setMovel] = useState(false);
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const eAdmin = conta.papeis.includes('admin');

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const consulta = window.matchMedia('(max-width: 860px)');
    const atualizar = () => setMovel(consulta.matches);
    atualizar();
    consulta.addEventListener('change', atualizar);
    return () => consulta.removeEventListener('change', atualizar);
  }, []);

  useEffect(() => {
    if (!aberta) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAberta(false);
        botaoMenu.current?.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [aberta]);

  return (
    <div className="app">
      <aside className={`lateral${aberta ? ' aberta' : ''}`} id="lateral" aria-label="Menu principal" inert={movel && !aberta ? true : undefined}>
        <Marca href="/" />
        <nav aria-label={PAINEL.menuModulos}>
          <p className="menu-titulo">{PAINEL.menuModulos}</p>
          <ul className="menu">
            <li>
              <a href="/" aria-current={atual === 'inicio' ? 'page' : undefined}>
                <span className="icone-menu" aria-hidden="true">
                  &#9679;
                </span>{' '}
                {PAINEL.inicio}
              </a>
            </li>
            {PAINEL.modulos.map((m) => (
              <li key={m}>
                <span className="item-off" aria-disabled="true">
                  <span className="icone-menu" aria-hidden="true">
                    &#9675;
                  </span>{' '}
                  {m} <span className="etiqueta">{PAINEL.emBreve}</span>
                </span>
              </li>
            ))}
          </ul>
        </nav>
        {eAdmin ? (
          <nav aria-label={PAINEL.menuAdmin}>
            <p className="menu-titulo">{PAINEL.menuAdmin}</p>
            <ul className="menu">
              <li>
                <a href="/equipe" aria-current={atual === 'equipe' ? 'page' : undefined}>
                  <span className="icone-menu" aria-hidden="true">
                    &#9679;
                  </span>{' '}
                  {PAINEL.equipe}
                </a>
              </li>
            </ul>
          </nav>
        ) : null}
      </aside>
      {aberta ? <div className="fundo-menu" aria-hidden="true" onClick={() => setAberta(false)} /> : null}
      <header className="topo">
        <button ref={botaoMenu} type="button" className="botao secundario botao-menu" aria-controls="lateral" aria-expanded={aberta} onClick={() => setAberta((a) => !a)}>
          {PAINEL.menu}
        </button>
        <SeletorConsultorio conta={conta} />
        <span className="espaco" />
        <MenuConta conta={conta} />
      </header>
      <main className="conteudo" id="principal">
        {children}
      </main>
    </div>
  );
}

/** Esqueleto de carregamento das páginas com menu (usado pelos `loading.tsx`). */
export function ConteudoCarregando({ rotulo = PAINEL.carregando }: { rotulo?: string }) {
  return (
    <div role="status">
      <span className="so-leitor">{rotulo}</span>
      <div className="grade">
        <div className="painel-cartao">
          <span className="esqueleto metade" />
          <span className="esqueleto linha" />
          <span className="esqueleto oitenta" />
        </div>
        <div className="painel-cartao">
          <span className="esqueleto quarenta" />
          <span className="esqueleto linha" />
          <span className="esqueleto setenta" />
        </div>
      </div>
    </div>
  );
}
