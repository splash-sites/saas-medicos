'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import * as acoesReais from '@/app/acoes-equipe';
import { criarServicoAuth } from './auth-supabase';
import type { Servicos } from './tipos';

const ContextoServicos = createContext<Servicos | null>(null);

/** Troca os serviços (testes e página de demonstração). Fora dele, valem os serviços reais. */
export function ProvedorServicos({ servicos, children }: { servicos: Servicos; children: ReactNode }) {
  return <ContextoServicos.Provider value={servicos}>{children}</ContextoServicos.Provider>;
}

export function useServicos(): Servicos {
  const injetados = useContext(ContextoServicos);
  const reais = useMemo<Servicos>(() => ({ auth: criarServicoAuth(), acoes: acoesReais }), []);
  return injetados ?? reais;
}
