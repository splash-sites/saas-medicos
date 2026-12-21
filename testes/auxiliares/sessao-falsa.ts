import type { FonteSessao, UsuarioVerificado } from '@/server/auth/sessao';

/** Fonte de sessão controlada pelo teste: simula "token já verificado" e o cookie do consultório ativo. */
export class SessaoFalsa implements FonteSessao {
  usuarioAtual: UsuarioVerificado | null = null;
  ativo: string | null = null;
  gravacoes: string[] = [];

  async usuario() {
    return this.usuarioAtual;
  }
  async consultorioAtivo() {
    return this.ativo;
  }
  async definirConsultorioAtivo(id: string) {
    this.ativo = id;
    this.gravacoes.push(id);
  }

  /** Entra como `userId` (com MFA por padrão) e escolhe o consultório ativo. */
  entrar(userId: string, consultorioId: string | null = null, aal = 'aal2') {
    this.usuarioAtual = { userId, aal };
    this.ativo = consultorioId;
    this.gravacoes = [];
  }
  sair() {
    this.usuarioAtual = null;
    this.ativo = null;
    this.gravacoes = [];
  }
}
