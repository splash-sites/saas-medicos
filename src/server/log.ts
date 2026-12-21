/**
 * Registro técnico. Regra do escopo (4.5): nunca CPF, nome, telefone, e-mail nem conteúdo.
 * Por isso a função só aceita um nome de ação e um código curto, nada de objetos livres.
 */
export function registrarFalha(acao: string, codigo: string): void {
  console.error(JSON.stringify({ nivel: 'erro', acao, codigo }));
}
