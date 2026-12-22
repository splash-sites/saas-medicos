'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AUTH, CONTATO, LINKS_LEGAIS, NOME_PRODUTO, PENDENCIA_LEGAL } from '@/lib/textos';

/** Peças pequenas e compartilhadas (classes do protótipo da Maya). Sem atributo style: a CSP de produção o bloqueia. */

export type TipoAlerta = 'erro' | 'aviso' | 'ok' | 'info';
const ICONE: Record<TipoAlerta, string> = { erro: '!', aviso: '!', ok: '\u2713', info: 'i' };

/** Erro e aviso usam role="alert"; sucesso e informação usam role="status". Nunca só a cor: ícone de texto e título. */
export function Alerta({ tipo, titulo, children, className = '' }: { tipo: TipoAlerta; titulo?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={`alerta ${tipo} ${className}`.trim()} role={tipo === 'erro' || tipo === 'aviso' ? 'alert' : 'status'}>
      <span className="icone" aria-hidden="true">
        {ICONE[tipo]}
      </span>
      <p>
        {titulo ? <strong>{titulo}</strong> : null}
        {children}
      </p>
    </div>
  );
}

export function Marca({ href = '/' }: { href?: string }) {
  return (
    <a className="auth-marca" href={href}>
      <span className="marca-sinal" aria-hidden="true">
        {NOME_PRODUTO.charAt(0)}
      </span>{' '}
      {NOME_PRODUTO}
    </a>
  );
}

/** Aviso de privacidade, termos e contato. Os documentos ainda não existem: os marcadores ficam visíveis (a tela não vai ao ar sem eles). */
export function RodapeLegal() {
  return (
    <>
      <nav className="rodape-legal" aria-label="Informações legais">
        <a href={LINKS_LEGAIS.privacidade.href}>{LINKS_LEGAIS.privacidade.rotulo}</a>
        <a href={LINKS_LEGAIS.termos.href}>{LINKS_LEGAIS.termos.rotulo}</a>
        <a href={LINKS_LEGAIS.contato.href}>{LINKS_LEGAIS.contato.rotulo}</a>
      </nav>
      <p className="auth-rodape sem-topo">
        <span className="marcador">{PENDENCIA_LEGAL}</span> {AUTH.pendenteLegal} <span className="marcador">{CONTATO}</span>.
      </p>
    </>
  );
}

/** Página de entrada (sem menu): marca, conteúdo e, se pedido, rodapé legal. */
export function CascaAuth({ children, legal = false }: { children: ReactNode; legal?: boolean }) {
  return (
    <main className="auth" id="principal">
      <Marca />
      {children}
      {legal ? <RodapeLegal /> : null}
    </main>
  );
}

export function Rotulo({ id, children }: { id: string; children: ReactNode }) {
  return (
    <label className="rotulo" htmlFor={id}>
      {children}
    </label>
  );
}

/** Campo de senha com Mostrar/Ocultar (aria-pressed) e autocomplete correto para gerenciador de senhas. */
export function CampoSenha({
  id,
  rotulo,
  valor,
  aoMudar,
  autoComplete,
  ajuda,
  descritoPor,
  invalido = false,
  children,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  ajuda?: string;
  descritoPor?: string;
  invalido?: boolean;
  children?: ReactNode;
}) {
  const [visivel, setVisivel] = useState(false);
  const idAjuda = `${id}-ajuda`;
  const ids = [ajuda ? idAjuda : '', descritoPor ?? ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="campo">
      <Rotulo id={id}>{rotulo}</Rotulo>
      <div className="entrada-com-botao">
        <input
          className="entrada"
          id={id}
          name={id}
          type={visivel ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          aria-describedby={ids}
          aria-invalid={invalido || undefined}
          required
        />
        <button type="button" aria-pressed={visivel} aria-label={AUTH.campos.mostrarOuOcultar} onClick={() => setVisivel((v) => !v)}>
          {visivel ? AUTH.campos.ocultar : AUTH.campos.mostrar}
        </button>
      </div>
      {ajuda ? (
        <p className="ajuda" id={idAjuda}>
          {ajuda}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** Lista de requisitos que marca sozinha ao digitar (senha com 12 ou mais caracteres e as duas iguais). */
export function Requisitos({ tamanhoOk, iguaisOk }: { tamanhoOk: boolean; iguaisOk: boolean }) {
  return (
    <ul className="requisitos">
      <li className={tamanhoOk ? 'ok' : undefined}>
        {AUTH.requisitos.tamanho}
        {tamanhoOk ? <span className="so-leitor"> (cumprido)</span> : null}
      </li>
      <li className={iguaisOk ? 'ok' : undefined}>
        {AUTH.requisitos.iguais}
        {iguaisOk ? <span className="so-leitor"> (cumprido)</span> : null}
      </li>
    </ul>
  );
}

/** Um campo só para o código de 6 números (funciona com preenchimento automático e leitor de tela). */
export function CampoCodigo({
  valor,
  aoMudar,
  erro,
  ajuda,
  autoFocar = false,
  id = 'codigo',
}: {
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string | null;
  ajuda?: string;
  autoFocar?: boolean;
  id?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocar) ref.current?.focus();
  }, [autoFocar]);
  const idErro = `${id}-erro`;
  const idAjuda = `${id}-ajuda`;
  return (
    <div className="campo campo-estreito">
      <Rotulo id={id}>{AUTH.codigoRotulo}</Rotulo>
      <input
        ref={ref}
        className="entrada campo-codigo"
        id={id}
        name={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        pattern="[0-9]{6}"
        placeholder="000000"
        value={valor}
        onChange={(e) => aoMudar(e.target.value.replace(/\D/g, '').slice(0, 6))}
        aria-invalid={erro ? true : undefined}
        aria-describedby={[ajuda ? idAjuda : '', erro ? idErro : ''].filter(Boolean).join(' ') || undefined}
      />
      {ajuda ? (
        <p className="ajuda" id={idAjuda}>
          {ajuda}
        </p>
      ) : null}
      {erro ? (
        <p className="erro-campo" id={idErro}>
          {erro}
        </p>
      ) : null}
    </div>
  );
}

/** Botão de envio que vira "carregando" (aria-busy, desativado, texto do estado). */
export function BotaoEnvio({
  carregando,
  textoCarregando,
  children,
  cheio = true,
  className = '',
  desativado = false,
}: {
  carregando: boolean;
  textoCarregando: string;
  children: ReactNode;
  cheio?: boolean;
  className?: string;
  desativado?: boolean;
}) {
  return (
    <button
      className={`botao ${cheio ? 'cheio' : ''} ${className}`.trim()}
      type="submit"
      disabled={carregando || desativado}
      aria-busy={carregando || undefined}
    >
      {carregando ? textoCarregando : children}
    </button>
  );
}

export function Esqueleto({ className = '' }: { className?: string }) {
  return <span className={`esqueleto ${className}`.trim()} />;
}

/** Janela sobre `<dialog>` nativo (foco preso e Esc). Sem showModal (ambiente de teste), cai para o atributo `open`. */
export function Janela({ aberta, aoFechar, titulo, children, rodape }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; rodape: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (aberta && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
      // Ao abrir, o foco vai para o primeiro campo (e não para o bloco rolável do conteúdo).
      el.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
    }
    if (!aberta && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [aberta]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClose={() => {
        if (aberta) aoFechar();
      }}
    >
      {aberta ? (
        <>
          <div className="dialogo-corpo">
            <h2 id={idTitulo}>{titulo}</h2>
            {children}
          </div>
          <div className="dialogo-rodape">{rodape}</div>
        </>
      ) : null}
    </dialog>
  );
}
