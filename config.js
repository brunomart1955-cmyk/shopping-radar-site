// =============================================================================
//  Configuração do site de venda do Shopping Radar
// =============================================================================
//  Edite aqui e publique de novo. Os preços devem bater com os da extensão
//  (shopping-radar-pro-v1.0.0/config/produto.js).
//  Link vazio = o botão aparece como "Em breve".
// =============================================================================
window.SITE = {
  // Link da extensão na Chrome Web Store (depois de publicada).
  webStore: '',

  // Link da área do cliente da Kiwify (onde o cliente vê as compras e cancela a assinatura).
  // Vazio = a página "Já comprei" explica para usar o link do e-mail da Kiwify.
  areaCliente: '',

  // E-mail de suporte (aparece no rodapé e na política de privacidade).
  contato: '',

  // Data da última atualização da política de privacidade.
  privacidadeAtualizadaEm: '17/12/2026',

  planos: [
    {
      id: 'mensal', titulo: 'Mensal', preco: 19, sufixo: '/mês',
      descricao: 'Cancele quando quiser.', botao: 'Assinar mensal',
      checkout: '' // link do checkout da Kiwify
    },
    {
      id: 'anual', titulo: 'Anual', preco: 149, sufixo: '/ano',
      descricao: 'Sai por R$ 12,42/mês. Economia de 35%.', botao: 'Assinar anual',
      fita: 'Melhor custo-benefício', destaque: true,
      checkout: ''
    },
    {
      id: 'fundador', titulo: 'Vitalício', preco: 1788, sufixo: 'uma vez',
      descricao: 'Pague uma vez e use para sempre, com as atualizações.', botao: 'Quero ser fundador',
      fita: 'Oferta de fundador',
      checkout: ''
    }
  ],

  // Limites do plano Grátis (iguais a limitesGratis da extensão).
  gratis: { produtos: 5, margemOfertas: 3, historicoDias: 3 }
};
