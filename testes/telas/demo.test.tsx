// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Demonstracao } from '@/componentes/demo/demonstracao';
import { TELAS_DEMO } from '@/componentes/demo/telas';
import { roteador, zerarNavegacao } from '../auxiliares/navegacao-falsa';

describe('demonstração (só desenvolvimento): cada tela aparece como o usuário a verá (F-1)', () => {
  it('/demo/codigo mostra o campo do código e NÃO redireciona', async () => {
    zerarNavegacao();
    render(<Demonstracao tela="codigo" estado="" />);
    expect(await screen.findByLabelText('Código de 6 números')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(roteador.replace).not.toHaveBeenCalled();
  });

  it('/demo/configurar-2fa mostra a variante real, dentro do cartão e com a frase de duração', async () => {
    zerarNavegacao();
    const { container } = render(<Demonstracao tela="configurar-2fa" estado="" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ative o código de segurança' })).toBeInTheDocument();
    expect(container.querySelector('.cartao')).not.toBeNull();
    expect(screen.getByText(/Leva 2 minutos/)).toBeInTheDocument();
  });

  it('/demo/configurar-2fa?estado=convite mostra o passo 2 do convite, também dentro do cartão', async () => {
    zerarNavegacao();
    const { container } = render(<Demonstracao tela="configurar-2fa" estado="convite" />);
    expect(await screen.findByAltText(/QR code/)).toBeInTheDocument();
    expect(container.querySelector('.cartao')).not.toBeNull();
  });

  it('toda tela da lista renderiza sem erro', () => {
    for (const tela of TELAS_DEMO) {
      const { unmount } = render(<Demonstracao tela={tela} estado="" />);
      unmount();
    }
  });
});
