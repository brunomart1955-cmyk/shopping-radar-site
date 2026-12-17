// Site de venda do Shopping Radar: preenche planos, links e limites a partir de config.js.
(function () {
  const S = window.SITE || {};
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reais = v => `R$ ${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`;
  const linkOk = u => /^https:\/\//.test(u || '');

  // Botões "Instalar": Chrome Web Store, ou "Em breve" enquanto não houver link.
  document.querySelectorAll('[data-instalar]').forEach(a => {
    if (linkOk(S.webStore)) {
      a.href = S.webStore;
      a.target = '_blank';
      a.rel = 'noopener';
    } else {
      a.removeAttribute('href');
      a.classList.add('desligado');
      a.title = 'A extensão está em análise na Chrome Web Store.';
      a.textContent = a.classList.contains('pequeno') ? 'Em breve' : 'Em breve na Chrome Web Store';
    }
  });

  // Planos
  const planos = $('#planos');
  if (planos) {
    planos.innerHTML = (S.planos || []).map(p => {
      const ok = linkOk(p.checkout);
      return `<article class="plano${p.destaque ? ' destaque' : ''}">
        ${p.fita ? `<span class="fita${p.id === 'fundador' ? ' escura' : ''}">${esc(p.fita)}</span>` : ''}
        <h3>${esc(p.titulo)}</h3>
        <div class="preco"><strong>${reais(p.preco)}</strong><span>${esc(p.sufixo)}</span></div>
        <p>${esc(p.descricao)}</p>
        ${ok
          ? `<a class="btn${p.destaque ? ' primario' : ''} bloco" href="${esc(p.checkout)}" target="_blank" rel="noopener">${esc(p.botao)}</a>`
          : `<span class="btn bloco desligado" title="Link de compra em breve">Em breve</span>`}
      </article>`;
    }).join('');
  }

  // Limites do plano Grátis na tabela
  const G = { produtos: 5, margemOfertas: 3, historicoDias: 3, ...(S.gratis || {}) };
  const TXT = {
    produtos: n => `até ${n}`,
    margemOfertas: n => `${n} mais ${n === 1 ? 'barato' : 'baratos'}`,
    historicoDias: n => `${n} ${n === 1 ? 'dia' : 'dias'}`
  };
  document.querySelectorAll('[data-lim]').forEach(td => {
    const n = Number(G[td.dataset.lim]);
    td.textContent = n > 0 ? TXT[td.dataset.lim](n) : '—';
  });

  // Contato, datas
  const contatoOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.contato || '');
  const c = $('#contato');
  if (c && contatoOk) { c.href = `mailto:${S.contato}`; c.hidden = false; }
  const ct = $('#contato-txt');
  if (ct && contatoOk) ct.innerHTML = `Escreva para <a href="mailto:${esc(S.contato)}">${esc(S.contato)}</a>.`;
  const aj = $('#ajuda-contato');
  if (aj && contatoOk) aj.innerHTML = `Ainda não chegou depois de 1 hora? Escreva para <a href="mailto:${esc(S.contato)}">${esc(S.contato)}</a> com o e-mail usado na compra.`;
  const ac = $('#area-cliente');
  if (ac && linkOk(S.areaCliente)) {
    ac.innerHTML = `<a class="btn primario" href="${esc(S.areaCliente)}" target="_blank" rel="noopener">Abrir minha área na Kiwify</a>`;
  }

  const at = $('#atualizada');
  if (at) at.textContent = S.privacidadeAtualizadaEm || '';
  const ano = $('#ano');
  if (ano) ano.textContent = new Date().getFullYear();
})();
