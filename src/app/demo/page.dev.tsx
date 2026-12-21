import { notFound } from 'next/navigation';
import { TELAS_DEMO } from '@/componentes/demo/telas';

/** Índice da demonstração (só em desenvolvimento: a extensão .dev.tsx não entra no build de produção). */
export default function IndiceDemo() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="auth" id="principal">
      <section className="cartao largo">
        <h1>Demonstração (só desenvolvimento)</h1>
        <p className="lead">Telas reais com serviços de mentira e dados fictícios. Os botões que navegam saem da demonstração.</p>
        <ul>
          {TELAS_DEMO.map((t) => (
            <li key={t}>
              <a href={`/demo/${t}`}>{t}</a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
