import type { Metadata } from 'next';
import { ErroCargaEquipe, SemPermissaoEquipe, TelaEquipe } from '@/componentes/equipe/tela-equipe';
import { registrarFalha } from '@/server/log';
import { carregarConta, carregarEquipeAtiva } from '@/server/leituras/pagina';

export const metadata: Metadata = { title: 'Equipe' };

export default async function PaginaEquipe() {
  const conta = await carregarConta();
  // Só administrador. O banco também confere (RLS): a tela é só a explicação.
  if (!conta.papeis.includes('admin')) return <SemPermissaoEquipe />;
  let dados;
  try {
    dados = await carregarEquipeAtiva(conta);
  } catch {
    registrarFalha('carregarEquipe', 'leitura');
    return <ErroCargaEquipe />;
  }
  return <TelaEquipe conta={conta} dados={dados} />;
}
