/**
 * Validade do nosso convite, ALINHADA à do link do Auth (R4-3). O link do Supabase vale pelo que estiver em
 * "Auth > Email > OTP expiry" no painel, com máximo de 24 h [a confirmar no painel]: o Selso deixa em 24 h (86400 s).
 * Convite mais longo que o link deixaria a pessoa com um convite vivo e um link morto.
 */
export const CONVITE_VALIDADE_HORAS = 24;
