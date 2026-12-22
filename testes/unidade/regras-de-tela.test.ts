import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diasAte } from '@/lib/datas';
import { AUTH, CONSULTORIO, DESCRICAO_PAPEL, EQUIPE, PAINEL, SEGURANCA, rotuloPapeis } from '@/lib/textos';

const RAIZ = join(__dirname, '..', '..');
const SRC = join(RAIZ, 'src');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

describe('regras de segurança da tela', () => {
  const codigo = arquivos(SRC).filter((a) => a.endsWith(".tsx"));

  it('nenhum atributo style inline no código (a CSP de produção o bloqueia)', () => {
    for (const arquivo of codigo) {
      const texto = readFileSync(arquivo, 'utf8');
      expect(texto, arquivo).not.toMatch(/\bstyle\s*=\s*[{"']/);
      expect(texto, arquivo).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });

  it('o CSS não importa nada de fora nem usa fonte externa', () => {
    const css = readFileSync(join(SRC, 'app', 'estilos.css'), 'utf8');
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/url\(/);
  });

  it('o layout raiz declara pt-BR, noindex e o link "Pular para o conteúdo"', () => {
    const layout = readFileSync(join(SRC, 'app', 'layout.tsx'), 'utf8');
    expect(layout).toContain('lang="pt-BR"');
    expect(layout).toContain('index: false');
    expect(layout).toContain('AUTH.pular');
  });

  it('a página do convite não manda referrer e as páginas de equipe/consultório não são de acesso aberto (cada uma chama o guarda)', () => {
    expect(readFileSync(join(SRC, 'app', '(auth)', 'convite', '[token]', 'page.tsx'), 'utf8')).toContain("referrer: 'no-referrer'");
    for (const pagina of ['(equipe)/(com-menu)/page.tsx', '(equipe)/(com-menu)/equipe/page.tsx', '(equipe)/(com-menu)/layout.tsx', '(equipe)/escolher-consultorio/page.tsx']) {
      expect(readFileSync(join(SRC, 'app', pagina), 'utf8'), pagina).toMatch(/carregarConta|carregarContexto/);
    }
  });

  it('o código das telas não mostra a mensagem original do servidor nem do Supabase', () => {
    for (const arquivo of arquivos(join(SRC, 'componentes')).filter((a) => !a.includes('demo'))) {
      const texto = readFileSync(arquivo, 'utf8');
      expect(texto, arquivo).not.toMatch(/\.erro\.mensagem|error\.message|erro\.message/);
    }
  });

  it('a demonstração só existe como *.dev.tsx e todas as suas páginas bloqueiam produção', () => {
    const demos = arquivos(join(SRC, 'app', 'demo'));
    expect(demos.length).toBeGreaterThan(0);
    for (const arquivo of demos) {
      expect(arquivo).toMatch(/\.dev\.tsx$/);
      expect(readFileSync(arquivo, 'utf8')).toContain("process.env.NODE_ENV === 'production'");
    }
    expect(readFileSync(join(RAIZ, 'next.config.ts'), 'utf8')).toContain("'dev.tsx'");
  });
});

describe('alvos de toque e leitura de tela (F-5, F-6)', () => {
  const css = readFileSync(join(SRC, 'app', 'estilos.css'), 'utf8');
  it('botão Mostrar da senha, logo e links soltos têm pelo menos 44 px (--alvo)', () => {
    expect(css).toMatch(/--alvo:\s*2\.75rem/);
    expect(css).toMatch(/\.entrada-com-botao button \{[^}]*top: 0; bottom: 0;[^}]*min-height: var\(--alvo\)/);
    expect(css).toMatch(/\.auth-marca \{[^}]*min-height: var\(--alvo\)/);
    expect(css).toMatch(/\.link-solto \{[^}]*min-height: var\(--alvo\)/);
    expect(readFileSync(join(SRC, 'componentes', 'auth', 'entrar.tsx'), 'utf8')).toContain('className="link-solto" href="/recuperar-senha"');
    expect(readFileSync(join(SRC, 'componentes', 'auth', 'recuperar.tsx'), 'utf8')).toContain('className="link-solto" href="/entrar"');
  });

  it('ações da equipe não quebram linha no desktop e voltam a quebrar nos cartões do celular', () => {
    expect(css).toMatch(/\.acoes-linha \{[^}]*flex-wrap: nowrap/);
    expect(css).toMatch(/\.acoes-linha \.botao \{ white-space: nowrap/);
    expect(css).toMatch(/@media[^{]*\{[\s\S]*\.acoes-linha \{[^}]*flex-wrap: wrap/);
  });
});

describe('textos aprovados pela Vera (não mudar sem passar por ela)', () => {
  it('mensagens genéricas de segurança, exatamente como definidas', () => {
    expect(`${SEGURANCA.loginFalhou.titulo} ${SEGURANCA.loginFalhou.texto}`).toBe('Não foi possível entrar. E-mail ou senha incorretos. Confira os dados e tente de novo.');
    expect(`${SEGURANCA.bloqueio.titulo} ${SEGURANCA.bloqueio.texto}`).toBe('Muitas tentativas. Por segurança, aguarde alguns minutos e tente de novo.');
    expect(`${SEGURANCA.codigoErrado.titulo} ${SEGURANCA.codigoErrado.texto}`).toBe('Código incorreto ou vencido. Digite o código que está aparecendo agora e tente de novo.');
    expect(SEGURANCA.pedidoSenhaEnviado).toBe('Se esse e-mail estiver cadastrado, você vai receber uma mensagem em alguns minutos, com o link para criar uma nova senha.');
    expect(`${SEGURANCA.conviteInvalido.titulo}. ${SEGURANCA.conviteInvalido.texto}`).toContain('Ele pode ter vencido, já ter sido usado ou ter sido cancelado.');
    expect(`${SEGURANCA.semPermissao.titulo} ${SEGURANCA.semPermissao.texto}`).toBe('Você não tem permissão para ver esta página. Se precisa dela, fale com um administrador do consultório.');
  });

  it('explicação do 2FA sem promessa absoluta e com o aviso de não compartilhar', () => {
    expect(AUTH.mfaExplicacao).toContain('é feito para guardar dados de pacientes');
    expect(AUTH.mfaExplicacao).toContain('Isso ajuda a proteger sua conta mesmo que alguém descubra a sua senha.');
    expect(AUTH.mfaExplicacao).toContain('O código é só seu: não passe para ninguém.');
    expect(AUTH.mfaExplicacao).not.toMatch(/só quem|100%|totalmente|impossível/i);
    expect(AUTH.mfaCodigo.nunca).toBe('Nunca informe este código a ninguém, nem a quem disser que é do suporte.');
  });

  it('lista única de aplicativos, sem Authy, e nenhum texto com travessão', () => {
    const tudo = JSON.stringify([AUTH, CONSULTORIO, PAINEL, EQUIPE, SEGURANCA, DESCRICAO_PAPEL]);
    expect(tudo).not.toMatch(/Authy/);
    expect(tudo).not.toMatch(/[\u2013\u2014]/);
    expect(AUTH.mfaConfigurar.passo1Texto).toContain('Google Authenticator ou Microsoft Authenticator, ou outro aplicativo compatível');
  });

  it('descrições dos papéis (ajustes 4 a 7)', () => {
    expect(DESCRICAO_PAPEL.admin).toBe('Configura o consultório e gerencia a equipe. Vê o financeiro completo, a auditoria e o cadastro dos pacientes. Não vê os documentos dos pacientes. Se a pessoa também tiver o papel de médico, vê só os documentos dos próprios pacientes.');
    expect(DESCRICAO_PAPEL.secretaria).toContain('Nos documentos, vê apenas tipo, data e se foi liberado ao paciente. Não abre o conteúdo.');
    expect(DESCRICAO_PAPEL.financeiro).toBe('Cuida de todo o financeiro. Dos pacientes, vê apenas o nome. A agenda é só para consulta: não pode alterar.');
    expect(DESCRICAO_PAPEL.medico).toContain('o cadastro dos pacientes do consultório');
  });

  it('ajustes da rodada 2 da Vera, exatamente como propostos', () => {
    expect(AUTH.convite.confirmarEmail.texto).toBe('Enviamos uma mensagem de confirmação para o e-mail do convite. Abra essa mensagem e clique no link. Depois, abra de novo o link do convite para continuar. Não chegou? Olhe a caixa de spam e espere alguns minutos.');
    expect(EQUIPE.convite.naoEntregue.texto).toBe('O convite aparece na lista como pendente, mas a pessoa não recebeu a mensagem. Cancele esse convite e envie outro em alguns minutos. Se continuar, escreva para a Splash em [CONTATO].');
    expect(EQUIPE.refazer.feito).toBe('Pedido registrado. A Splash vai refazer o código depois de confirmar o pedido com você.');
    expect(PAINEL.prontoTexto).not.toMatch(/segurança/);
    expect(PAINEL.prontoTexto).toContain('Por enquanto, você já pode entrar e organizar a equipe.');
    expect(CONSULTORIO.nenhumLead).toBe('Peça a um administrador do consultório para convidar você de novo.');
    expect(JSON.stringify(AUTH.convite)).not.toContain('Seu nome completo');
  });

  it('rótulos de papéis em lista', () => {
    expect(rotuloPapeis(['admin'])).toBe('Administrador');
    expect(rotuloPapeis(['admin', 'medico'])).toBe('Administrador e Médico');
    expect(rotuloPapeis(['admin', 'medico', 'financeiro'])).toBe('Administrador, Médico e Financeiro');
    expect(rotuloPapeis([])).toBe('');
  });

  it('textos que dependem de contagem e prazo', () => {
    expect(EQUIPE.legenda(1)).toBe('1 pessoa');
    expect(EQUIPE.legenda(6)).toBe('6 pessoas');
    expect(EQUIPE.venceEm(0)).toBe('Convite enviado, vence hoje');
    expect(EQUIPE.venceEm(1)).toBe('Convite enviado, vence em 1 dia');
    expect(EQUIPE.venceEm(2)).toBe('Convite enviado, vence em 2 dias');
  });
});

describe('diasAte', () => {
  const agora = '2026-12-21T12:00:00.000Z';
  it('arredonda para cima; vencido ou data inválida dá 0', () => {
    expect(diasAte('2026-12-23T12:00:00.000Z', agora)).toBe(2);
    expect(diasAte('2026-12-22T11:00:00.000Z', agora)).toBe(1);
    expect(diasAte('2026-12-21T12:00:00.000Z', agora)).toBe(0);
    expect(diasAte('2026-12-20T12:00:00.000Z', agora)).toBe(0);
    expect(diasAte('lixo', agora)).toBe(0);
  });
});
