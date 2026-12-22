/**
 * Arquivo único de textos da tela (05-design-fatia1.md, seção 5). Todo texto aprovado pela Vera mora aqui:
 * a revisão e a troca do nome do produto acontecem em um lugar só. NÃO mude texto marcado como "aprovado"
 * sem passar pela Vera de novo. Texto marcado como "NOVO" ainda não foi revisado por ela.
 */
import type { Papel } from './validacao/comum';

/** Nome provisório do produto (trocar só aqui quando o nome sair). */
export const NOME_PRODUTO = 'Painel do consultório';

/** Marcadores que continuam visíveis até haver e-mail de contato e documentos legais (não publicar sem eles). */
export const CONTATO = '[CONTATO]';
export const PENDENCIA_LEGAL = '[PENDENTE: advogado e Selso]';
export const LINKS_LEGAIS = {
  privacidade: { rotulo: 'Aviso de privacidade', href: '#' },
  termos: { rotulo: 'Termos de uso', href: '#' },
  contato: { rotulo: 'Contato', href: '#' },
} as const;

export const RESPONSAVEL = 'Selso Pacheco (Splash Sistemas)';

export const ROTULO_PAPEL: Record<Papel, string> = {
  admin: 'Administrador',
  medico: 'Médico',
  secretaria: 'Secretária',
  financeiro: 'Financeiro',
};

/** Seção 4.3 do design, com os ajustes 4 a 7 da Vera (aprovado). */
export const DESCRICAO_PAPEL: Record<Papel, string> = {
  admin:
    'Configura o consultório e gerencia a equipe. Vê o financeiro completo, a auditoria e o cadastro dos pacientes. Não vê os documentos dos pacientes. Se a pessoa também tiver o papel de médico, vê só os documentos dos próprios pacientes.',
  medico:
    'Atende pacientes. Vê a própria agenda, o cadastro dos pacientes do consultório, os documentos dos próprios pacientes e os próprios recebimentos.',
  secretaria:
    'Cuida da recepção. Vê a agenda de todos, cadastra pacientes e lança recebimentos. Nos documentos, vê apenas tipo, data e se foi liberado ao paciente. Não abre o conteúdo.',
  financeiro: 'Cuida de todo o financeiro. Dos pacientes, vê apenas o nome. A agenda é só para consulta: não pode alterar.',
};

export function rotuloPapeis(papeis: readonly Papel[]): string {
  const nomes = papeis.map((p) => ROTULO_PAPEL[p]);
  if (nomes.length <= 1) return nomes.join('');
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** Mensagens de segurança (seção 4.1). Genéricas de propósito: não revelam se a conta existe. */
export const SEGURANCA = {
  loginFalhou: { titulo: 'Não foi possível entrar.', texto: 'E-mail ou senha incorretos. Confira os dados e tente de novo.' },
  bloqueio: { titulo: 'Muitas tentativas.', texto: 'Por segurança, aguarde alguns minutos e tente de novo.' },
  bloqueioCodigo: { titulo: 'Muitas tentativas.', texto: 'Aguarde alguns minutos e tente de novo.' },
  sessaoEncerrada: { titulo: 'Sua sessão terminou.', texto: 'Por segurança, entre de novo para continuar.' },
  codigoErrado: { titulo: 'Código incorreto ou vencido.', texto: 'Digite o código que está aparecendo agora e tente de novo.' },
  codigoErradoAtivacao: {
    titulo: 'Código incorreto ou vencido.',
    texto: 'Digite o código que está aparecendo agora. Se continuar errando, confira se a hora do celular está certa.',
  },
  pedidoSenhaEnviado:
    'Se esse e-mail estiver cadastrado, você vai receber uma mensagem em alguns minutos, com o link para criar uma nova senha.',
  conviteInvalido: {
    titulo: 'Este convite não está mais válido',
    texto: 'Ele pode ter vencido, já ter sido usado ou ter sido cancelado. Peça um novo convite a quem convidou você.',
  },
  linkInvalido: { titulo: 'Este link não está mais válido', texto: 'Ele pode ter vencido ou já ter sido usado. Peça um novo link.' },
  semPermissao: {
    titulo: 'Você não tem permissão para ver esta página.',
    texto: 'Se precisa dela, fale com um administrador do consultório.',
  },
  naoEncontrado: { titulo: 'Página não encontrada', texto: 'O endereço não existe ou você não tem acesso a ele.' },
} as const;

export const AUTH = {
  entrar: {
    titulo: 'Entrar',
    lead: 'Use o e-mail e a senha da sua conta.',
    rodape: 'Depois da senha, pedimos um código do aplicativo autenticador no seu celular.',
    esqueci: 'Esqueci minha senha',
  },
  mfaExplicacao:
    'Este painel é feito para guardar dados de pacientes, que são dados de saúde e precisam de cuidado extra. Por isso, além da senha, você vai usar um código de 6 números que muda a cada 30 segundos, gerado no seu celular. Isso ajuda a proteger sua conta mesmo que alguém descubra a sua senha. O código é só seu: não passe para ninguém.',
  mfaDuracao: 'Leva 2 minutos e é feito uma vez só.',
  mfaConfigurar: {
    titulo: 'Ative o código de segurança',
    passo1: 'Instale um aplicativo autenticador',
    passo1Texto:
      'No celular, use um aplicativo que gere códigos (por exemplo, Google Authenticator ou Microsoft Authenticator, ou outro aplicativo compatível). Se você já tem um, pode usar o mesmo.',
    passo1Curto: 'Por exemplo, Google Authenticator ou Microsoft Authenticator, ou outro aplicativo compatível.',
    passo2: 'Adicione esta conta no aplicativo',
    passo2Texto:
      'Abra o aplicativo, escolha adicionar conta e aponte a câmera para o QR code. Se a câmera não funcionar, digite a chave ao lado.',
    passo2Curto: 'Aponte a câmera para o QR code. Se não funcionar, digite a chave ao lado.',
    passo3: 'Digite o código que aparece no aplicativo',
    passo3Curto: 'Digite o código que aparece',
    chave: 'Chave para digitar',
    copiar: 'Copiar chave',
    copiada: 'Chave copiada.',
    botao: 'Ativar código de segurança',
    botaoConvite: 'Ativar e entrar no painel',
    carregando: 'Confirmando...',
    gerando: 'Preparando seu QR code...',
    perdeu:
      'Peça a um administrador do consultório para desfazer este passo. Você refaz o cadastro na próxima entrada. Se você é o único administrador, entre em contato com a Splash pelo e-mail',
    perdeuFim: 'Vamos pedir que você confirme sua identidade antes de qualquer ação.',
    pronto: {
      aviso: 'Código de segurança ativado.',
      avisoTexto: 'A partir de agora, você usa a senha e o código do aplicativo para entrar.',
      titulo: 'Tudo pronto',
      lead: 'Na próxima vez que entrar, abra o aplicativo autenticador e digite o código que aparece.',
      continuar: 'Continuar',
    },
    tentar: 'Tentar de novo',
    falhaPreparar: { titulo: 'Não foi possível preparar o código de segurança.', texto: 'Tente de novo em instantes.' },
  },
  mfaCodigo: {
    titulo: 'Digite o código do aplicativo',
    lead: 'Abra o aplicativo autenticador no seu celular e digite o código de 6 números que aparece para esta conta.',
    botao: 'Confirmar',
    carregando: 'Confirmando...',
    nunca: 'Nunca informe este código a ninguém, nem a quem disser que é do suporte.',
    perdeu:
      'Peça a um administrador do consultório para desfazer o código de segurança da sua conta. Se você é o único administrador, entre em contato com a Splash pelo e-mail',
    sair: 'Sair e entrar com outra conta',
  },
  codigoRotulo: 'Código de 6 números',
  codigoAjuda: 'O código muda a cada 30 segundos.',
  codigoInvalido: 'Digite os 6 números que aparecem no aplicativo.',
  convite: {
    passos: ['1. Sua senha', '2. Código de segurança'],
    passoAtual: 'Passo atual: ',
    tituloComConsultorio: (nome: string) => `Você foi convidado(a) para o ${nome}`,
    tituloGenerico: 'Você recebeu um convite',
    leadComPapel: 'Seu papel será',
    leadComPapelFim: 'Crie sua senha para começar.',
    leadGenerico: 'Crie sua senha para começar.',
    email: 'E-mail do convite',
    emailAjuda: 'Mostramos só parte do e-mail, por segurança. Ele não pode ser trocado aqui.',
    senha: 'Crie uma senha',
    senhaAjuda: 'Uma frase longa é mais segura e mais fácil de lembrar. Exemplo: "cafe com leite as sete".',
    repita: 'Repita a senha',
    erroSenha: { titulo: 'Revise a senha.', texto: 'Use pelo menos 12 caracteres e digite a mesma senha nos dois campos.' },
    ciencia: 'Ao criar sua conta, você confirma que leu o',
    cienciaE: 'e os',
    continuar: 'Continuar',
    salvando: 'Salvando...',
    jaTenhoConta: 'Já tenho conta: entrar',
    // NOVO (não revisado pela Vera): o link do e-mail não chegou a abrir a sessão (aberto pela metade, vencido ou em outro aparelho sem passar pelo link inteiro).
    semSessao: {
      titulo: 'Abra o link do e-mail de novo.',
      texto: 'Para criar a senha, abra o link que enviamos por e-mail. Se ele já foi usado ou venceu, peça um novo convite a quem convidou você.',
    },
    // Texto proposto pela Vera (rodada 3, R3-1): "já tem uma conta" só aparece depois de o token ser validado.
    entrarPrimeiro: {
      titulo: 'Entre na sua conta para aceitar o convite.',
      texto:
        'O e-mail deste convite já tem uma conta. Entre com a sua senha e o código de segurança. Depois, abra de novo o link do convite que recebeu por e-mail. Não encontra o e-mail? Peça um novo convite a quem convidou você.',
      entrar: 'Entrar',
    },
    // NOVO (texto proposto pela Iara, MARCADO PARA A VERA): quem entrou com outra conta e abriu o link do convite.
    outroEmail: {
      titulo: 'Este convite é para outro e-mail.',
      texto: 'Você entrou com uma conta diferente da do convite. Saia e entre com o e-mail que recebeu o convite.',
      sair: 'Sair e entrar com outra conta',
    },
    carregandoConvite: 'Abrindo o convite',
    falha: { titulo: 'Não foi possível continuar.', texto: 'Tente de novo em instantes.' },
  },
  // NOVO (não revisado pela Vera): página do botão "Continuar" do link do e-mail (a verificação só roda no clique).
  confirmar: {
    tituloConvite: 'Continuar para o convite',
    tituloSenha: 'Continuar para criar a nova senha',
    texto: 'Para a sua segurança, o acesso só é liberado quando você clicar no botão abaixo.',
    continuar: 'Continuar',
    confirmando: 'Confirmando...',
    // Vera (rodada 4, R4-1): no convite a pessoa não "pediu" nada.
    cancelarConvite: 'Não esperava este convite',
    cancelarSenha: 'Não fui eu que pedi',
    falha: { titulo: 'Não foi possível continuar.', texto: 'Tente de novo em instantes.' },
  },
  // Texto da Vera (rodada 4, R4-2): não afirma a causa (vencido, usado ou cancelado) nem para link inexistente.
  // Destino do botão "Não esperava este convite" / "Não fui eu que pedi": nada é consumido nem alterado.
  nadaAlterado: {
    titulo: 'Tudo certo, nada foi alterado.',
    textoConvite: 'O convite não foi aceito. Você pode fechar esta página.',
    textoSenha: 'Sua senha continua a mesma. Você pode fechar esta página. Se receber vários pedidos assim, avise um administrador do consultório.',
  },
  linkVencidoConvite: {
    titulo: 'Este link não está mais válido.',
    texto: 'Ele pode ter vencido (o link do convite vale por 24 horas), já ter sido usado ou ter sido cancelado. Peça um novo convite a quem convidou você.',
    entrar: 'Já tenho conta: entrar',
  },
  recuperar: {
    titulo: 'Esqueceu a senha?',
    lead: 'Digite o e-mail da sua conta. Vamos enviar um link para você criar uma nova senha.',
    email: 'E-mail',
    emailInvalido: 'Digite um e-mail válido, como nome@clinica.com.br.',
    enviar: 'Enviar link',
    enviando: 'Enviando...',
    voltar: 'Voltar para entrar',
    enviadoTitulo: 'Confira seu e-mail',
    enviadoTexto: 'Não chegou? Olhe a caixa de spam e espere alguns minutos antes de pedir de novo. O link vale por tempo limitado.',
    novaTitulo: 'Crie uma nova senha',
    novaLead: 'Escolha uma senha que você não usa em outro lugar.',
    novaSenha: 'Nova senha',
    novaSenhaAjuda: 'Uma frase longa é mais segura e mais fácil de lembrar.',
    repita: 'Repita a nova senha',
    salvar: 'Salvar nova senha',
    salvando: 'Salvando...',
    pedirNovo: 'Pedir novo link',
    feitoTitulo: 'Senha alterada',
    feitoAviso: 'Senha alterada.',
    feitoTexto: 'Entre com a nova senha. Você ainda vai precisar do código do aplicativo autenticador.',
    irEntrar: 'Ir para a entrada',
    verificando: 'Conferindo o link...',
  },
  campos: {
    email: 'E-mail',
    senha: 'Senha',
    entrar: 'Entrar',
    entrando: 'Entrando...',
    mostrar: 'Mostrar',
    ocultar: 'Ocultar',
    mostrarOuOcultar: 'Mostrar ou ocultar a senha',
  },
  requisitos: { tamanho: 'Pelo menos 12 caracteres', iguais: 'As duas senhas são iguais' },
  pular: 'Pular para o conteúdo',
  pendenteLegal: 'Links ainda sem documento. Contato:',
} as const;

export const CONSULTORIO = {
  titulo: 'Em qual consultório você vai trabalhar?',
  lead: 'Você participa de mais de um. Você pode trocar de consultório a qualquer momento, no topo da tela.',
  lista: 'Seus consultórios',
  papel: 'Seu papel:',
  nota: 'Se você tem só um consultório, esta tela não aparece: o painel abre direto.',
  nenhumTitulo: 'Sua conta ainda não está em nenhum consultório',
  nenhumLead: 'Peça a um administrador do consultório para convidar você de novo.',
  carregando: 'Carregando seus consultórios',
  abrindo: 'Abrindo o seu consultório',
  erro: { titulo: 'Não foi possível carregar seus consultórios.', texto: 'Tente de novo em instantes.' },
  erroTrocar: { titulo: 'Não foi possível abrir este consultório.', texto: 'Tente de novo em instantes.' },
  tentar: 'Tentar de novo',
  sair: 'Sair',
} as const;

export const PAINEL = {
  menuModulos: 'Módulos',
  menuAdmin: 'Administração',
  emBreve: 'Em breve',
  inicio: 'Início',
  modulos: ['Agenda', 'Pacientes', 'Financeiro', 'Documentos', 'Auditoria'] as const,
  equipe: 'Equipe',
  menu: 'Menu',
  trocar: 'Trocar de consultório',
  ativo: 'Ativo',
  sair: 'Sair',
  contaDe: (nome: string) => `Menu da conta de ${nome}`,
  consultorioAtivo: (nome: string) => `Consultório ativo: ${nome}. Trocar consultório`,
  suaConta: 'Sua conta',
  papeisNeste: 'Papéis neste consultório:',
  codigoSeguranca: 'Código de segurança:',
  ativado: 'Ativado',
  montarEquipe: 'Monte sua equipe',
  montarEquipeTexto: 'Convide as pessoas que vão usar o painel e escolha o papel de cada uma.',
  irEquipe: 'Ir para Equipe',
  prontoTitulo: 'Seu painel está pronto',
  prontoTexto:
    'Agenda, pacientes, financeiro, documentos e auditoria aparecem no menu à medida que forem liberados. Por enquanto, você já pode entrar e organizar a equipe.',
  // NOVO (não revisado pela Vera): início para quem não vê o item Equipe (secretária, médico, financeiro).
  prontoTextoSemEquipe:
    'Agenda, pacientes, financeiro, documentos e auditoria aparecem no menu, conforme o seu papel, à medida que forem liberados. Por enquanto, você já pode entrar e usar o painel.',
  carregando: 'Carregando o painel',
  falhaTrocar: 'Não foi possível trocar de consultório. Tente de novo.',
} as const;

export const EQUIPE = {
  titulo: 'Equipe',
  lead: (consultorio: string) => `Quem pode entrar no ${consultorio} e o que cada pessoa pode fazer.`,
  convidar: '+ Convidar pessoa',
  voltarInicio: 'Voltar ao início',
  erroCarga: { titulo: 'Não foi possível carregar a equipe.', texto: 'Tente de novo em instantes.' },
  tentar: 'Tentar de novo',
  vazioTitulo: 'Você é a única pessoa por aqui',
  vazioTexto:
    'Convide quem vai usar o painel, como médicos, secretária e financeiro. Cada pessoa recebe um e-mail para criar a própria senha e ativar o código de segurança. Dê a cada pessoa só o papel de que ela precisa.',
  carregando: 'Carregando a equipe',
  legenda: (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`),
  colunas: { nome: 'Nome', papeis: 'Papéis', situacao: 'Situação', acoes: 'Ações' },
  voce: '(você)',
  situacao: { ativo: 'Ativo', pendente: 'Convite pendente', desativado: 'Desativado' },
  semAcesso: 'Sem acesso',
  refazerPedido: 'Código a refazer',
  nota: 'Quem é desativado perde o acesso na hora. O registro das ações da pessoa continua guardado, por segurança.',
  semNome: 'Nome não informado',
  venceEm: (dias: number) =>
    dias <= 0 ? 'Convite enviado, vence hoje' : dias === 1 ? 'Convite enviado, vence em 1 dia' : `Convite enviado, vence em ${dias} dias`,
  acoes: {
    mudar: 'Mudar papéis',
    desativar: 'Desativar',
    cancelar: 'Cancelar convite',
    refazer: 'Refazer código',
    mudarDe: (nome: string) => `Mudar papéis de ${nome}`,
    desativarNome: (nome: string) => `Desativar ${nome}`,
    cancelarDe: (email: string) => `Cancelar convite de ${email}`,
    refazerDe: (nome: string) => `Refazer o código de segurança de ${nome}`,
  },
  convite: {
    titulo: 'Convidar pessoa',
    ajuda: 'A pessoa recebe um e-mail com um link para criar a senha. O convite vale por 24 horas.',
    nome: 'Nome da pessoa',
    nomeErro: 'Digite o nome da pessoa, com pelo menos 2 letras.',
    email: 'E-mail da pessoa',
    emailPlaceholder: 'nome@clinica.com.br',
    emailErro: 'Digite um e-mail válido, como nome@clinica.com.br.',
    papeis: 'Papéis (escolha pelo menos um)',
    papelErro: 'Escolha pelo menos um papel.',
    ja: { titulo: 'Este e-mail já faz parte da equipe.', texto: 'Para mudar o papel, use "Mudar papéis" na lista.' },
    falha: { titulo: 'Não foi possível enviar o convite.', texto: 'Tente de novo em instantes.' },
    // NOVO (não revisado pela Vera): o convite foi criado, mas o envio do e-mail ainda não está ligado (SMTP, S7).
    naoEntregue: {
      titulo: 'O convite foi criado, mas o e-mail não foi enviado.',
      texto: `O convite aparece na lista como pendente, mas a pessoa não recebeu a mensagem. Cancele esse convite e envie outro em alguns minutos. Se continuar, escreva para a Splash em ${CONTATO}.`,
    },
    limite: { titulo: 'Muitas tentativas.', texto: 'Aguarde um pouco e tente de novo.' },
    cancelar: 'Cancelar',
    enviar: 'Enviar convite',
    enviando: 'Enviando...',
    enviado: (email: string) => `Convite enviado para ${email}. Vale por 24 horas.`,
  },
  papeis: {
    titulo: (nome: string) => `Mudar papéis de ${nome}`,
    legenda: 'Papéis (escolha pelo menos um)',
    nota: 'A mudança vale na próxima vez que a pessoa abrir uma página do painel.',
    ultimo: {
      titulo: 'Este é o único administrador.',
      texto: 'O consultório precisa de pelo menos um. Antes de tirar este papel, dê o papel de administrador a outra pessoa da equipe.',
    },
    salvar: 'Salvar papéis',
    salvando: 'Salvando...',
    salvo: 'Papéis atualizados.',
    nenhum: 'Escolha pelo menos um papel.',
  },
  desativar: {
    titulo: (nome: string) => `Desativar ${nome}?`,
    texto:
      'A pessoa perde o acesso ao painel agora. O registro do que a pessoa fez no painel continua guardado, por segurança e para fins de auditoria, e não é apagado. Para dar acesso de novo, será preciso enviar um novo convite.',
    ultimo: {
      titulo: 'Não é possível desativar o único administrador.',
      texto: 'O consultório precisa de pelo menos um. Antes, dê o papel de administrador a outra pessoa da equipe.',
    },
    botao: 'Desativar',
    desativando: 'Desativando...',
    feito: 'Pessoa desativada.',
  },
  cancelarConvite: {
    titulo: 'Cancelar o convite?',
    antes: 'O link enviado para',
    depois: 'deixa de funcionar. Você pode enviar um novo convite depois.',
    voltar: 'Voltar',
    botao: 'Cancelar convite',
    cancelando: 'Cancelando...',
    feito: 'Convite cancelado.',
  },
  // NOVO (não revisado pela Vera): refazer o código de segurança (ponto 2 da Maya, escopo 4.3).
  refazer: {
    titulo: (nome: string) => `Refazer o código de segurança de ${nome}?`,
    texto:
      'Use quando a pessoa perdeu o celular. Confirme quem está pedindo pessoalmente ou por um canal que você já conhecia, nunca por uma mensagem recebida. O pedido fica registrado. Nunca peça a senha nem o código da pessoa.',
    botao: 'Registrar pedido',
    registrando: 'Registrando...',
    feito: 'Pedido registrado. A Splash vai refazer o código depois de confirmar o pedido com você.',
  },
  geral: {
    naoEncontrado: 'Esta pessoa não está mais na equipe. A lista foi atualizada.',
    limite: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
    falha: 'Não foi possível concluir. Tente de novo em instantes.',
    fechar: 'Fechar',
  },
} as const;

export const ERRO_PAGINA = {
  titulo: 'Não foi possível carregar esta página.',
  texto: 'Tente de novo em instantes.',
  tentar: 'Tentar de novo',
} as const;
