import { createHash, randomBytes } from 'node:crypto';

/** 32 bytes aleatórios em base64url (43 caracteres). Mostrado uma vez e nunca gravado. */
export function gerarToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * SHA-256 em hexadecimal (64 caracteres). Basta para token de 256 bits aleatórios:
 * não há o que adivinhar por dicionário.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
