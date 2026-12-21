import type { NextConfig } from 'next';

const configuracao: NextConfig = {
  reactStrictMode: true,
  // Não anunciar a tecnologia do servidor.
  poweredByHeader: false,
};

export default configuracao;
