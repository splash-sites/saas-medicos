/**
 * Máscara do e-mail do convite (igual à de `app.convite_publico` no banco): 1 letra se a parte antes do @ tiver
 * até 3 caracteres, senão 2; depois `***` fixo (nunca um asterisco por letra) e o domínio inteiro.
 * Serve só para comparar o e-mail da sessão com o do convite na tela, sem o servidor revelar nada a mais.
 */
export function mascararEmail(email: string): string {
  const arroba = email.indexOf('@');
  const local = arroba < 0 ? email : email.slice(0, arroba);
  const dominio = arroba < 0 ? '' : email.slice(arroba + 1);
  return `${local.slice(0, local.length > 3 ? 2 : 1)}***@${dominio}`;
}
