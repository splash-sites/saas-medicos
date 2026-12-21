import type { NextConfig } from 'next';

const configuracao: NextConfig = {
  reactStrictMode: true,
  // Não anunciar a tecnologia do servidor.
  poweredByHeader: false,
  // A página de demonstração (src/app/demo, arquivos *.dev.tsx) só existe fora de produção: no `next build` essas
  // extensões não entram, então a rota não é compilada nem publicada.
  pageExtensions: process.env.NODE_ENV === 'production' ? ['tsx', 'ts'] : ['tsx', 'ts', 'dev.tsx'],
};

export default configuracao;
