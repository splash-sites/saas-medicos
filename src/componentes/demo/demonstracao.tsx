'use client';

import { useMemo } from 'react';
import { FluxoConvite } from '../auth/convite';
import { FormularioEntrar } from '../auth/entrar';
import { FluxoMfaConfigurar, FormularioCodigo } from '../auth/mfa';
import { FormularioNovaSenha, FormularioPedidoSenha } from '../auth/recuperar';
import { CascaPainel, ConteudoCarregando } from '../casca-painel';
import { EscolherConsultorio } from '../consultorio';
import { ErroCargaEquipe, EsqueletoEquipe, SemPermissaoEquipe, TelaEquipe } from '../equipe/tela-equipe';
import { PainelInicio } from '../painel-inicio';
import { ProvedorServicos } from '@/lib/servicos/contexto';
import type { TelaDemo } from './telas';
import { CONSULTORIO_EXEMPLO, CONSULTORIO_OUTRO, contaExemplo, criarServicosDemo, equipeExemplo, equipeSoVoce } from './servicos-demo';

const TOKEN_DEMO = 'A'.repeat(43);

/**
 * Demonstração visual SEM Supabase: as telas reais com serviços de mentira e dados fictícios.
 * Estados por endereço: /demo/equipe?estado=vazio. Só existe em desenvolvimento (arquivos *.dev.tsx).
 */
export function Demonstracao({ tela, estado }: { tela: TelaDemo; estado: string }) {
  const vencido = tela === 'nova-senha' && estado === 'vencido';
  // A tela do código só aparece se o serviço disser que já existe um fator; as outras partem de "sem fator".
  const servicos = useMemo(() => criarServicosDemo(undefined, tela === 'codigo' ? 'codigo' : 'configurar', vencido), [tela, vencido]);
  return <ProvedorServicos servicos={servicos}>{renderizar(tela, estado)}</ProvedorServicos>;
}

function renderizar(tela: TelaDemo, estado: string) {
  switch (tela) {
    case 'entrar':
      return <FormularioEntrar sessaoEncerrada={estado === 'sessao'} />;
    case 'codigo':
      return <FormularioCodigo />;
    case 'configurar-2fa':
      return estado === 'convite' ? (
        <div className="cartao largo">
          <FluxoMfaConfigurar modo="convite" aoAtivar={async () => true} />
        </div>
      ) : (
        <FluxoMfaConfigurar />
      );
    case 'convite':
      return estado === 'invalido' ? (
        <FluxoConvite token="" tokenValido={false} />
      ) : (
        <FluxoConvite
          token={TOKEN_DEMO}
          convite={estado === 'sem-dados' ? null : { consultorio: CONSULTORIO_EXEMPLO.nome, papeis: ['secretaria'], email: 'marina.oliveira@exemplo.test' }}
        />
      );
    case 'recuperar-senha':
      return <FormularioPedidoSenha />;
    case 'nova-senha':
      return <FormularioNovaSenha />;
    case 'consultorio':
      return <EscolherConsultorio consultorios={estado === 'nenhum' ? [] : estado === 'um' ? [CONSULTORIO_EXEMPLO] : [CONSULTORIO_EXEMPLO, CONSULTORIO_OUTRO]} />;
    case 'painel':
      return (
        <CascaPainel conta={contaExemplo(estado === 'secretaria' ? ['secretaria'] : ['admin', 'medico'])} atual="inicio">
          {estado === 'carregando' ? <ConteudoCarregando /> : <PainelInicio conta={contaExemplo(estado === 'secretaria' ? ['secretaria'] : ['admin', 'medico'])} />}
        </CascaPainel>
      );
    case 'equipe': {
      const conta = contaExemplo(estado === 'semacesso' ? ['secretaria'] : ['admin', 'medico']);
      return (
        <CascaPainel conta={conta} atual="equipe">
          {estado === 'carregando' ? <EsqueletoEquipe /> : estado === 'erro' ? <ErroCargaEquipe /> : estado === 'semacesso' ? <SemPermissaoEquipe /> : <TelaEquipe conta={conta} dados={estado === 'vazio' ? equipeSoVoce() : equipeExemplo()} />}
        </CascaPainel>
      );
    }
  }
}
