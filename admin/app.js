// =============================================================================
//  Shopping Radar — painel web de licenças
//  Login com Supabase Auth; dados protegidos pelo RLS da migration
//  supabase/migrations/20261217120000_licencas.sql (só quem está em
//  public.admins vê alguma coisa).
//  Abra com ?demo=1 para ver o painel com dados de exemplo (nada é gravado).
// =============================================================================
'use strict';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reais = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = v => v ? new Date(v).toLocaleDateString('pt-BR') : '—';
const dataHora = v => v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const DIA = 864e5;
const NOME_PLANO = { mensal: 'Mensal', anual: 'Anual', vitalicio: 'Fundador', teste: 'Teste' };
const NOME_SIT = { ativo: 'Ativo', cancelado: 'Cancelado', expirado: 'Expirado', reembolsado: 'Reembolsado', bloqueado: 'Bloqueado' };
const DICA_SIT = { cancelado: 'Cancelou a assinatura: continua Pro até o fim do período pago' };
const NOME_ACAO = {
  criar: 'Criada no painel', liberar: 'Liberada', bloquear: 'Bloqueada', estender: 'Validade estendida',
  vitalicio: 'Tornada vitalícia', resetar: 'Dispositivos resetados', dispositivo_novo: 'Novo computador ativado',
  kiwify_aprovada: 'Kiwify: compra aprovada', kiwify_renovada: 'Kiwify: renovada', kiwify_atrasada: 'Kiwify: pagamento atrasado',
  kiwify_cancelada: 'Kiwify: assinatura cancelada', kiwify_reembolso: 'Kiwify: reembolso / chargeback',
  nova_chave: 'Chave trocada (computadores liberados)', reenvio_chave: 'Cliente pediu a chave de novo (Esqueci minha chave)'
};
const NOME_EVENTO = {
  order_approved: 'Compra aprovada', subscription_renewed: 'Assinatura renovada', subscription_late: 'Assinatura atrasada',
  subscription_canceled: 'Assinatura cancelada', order_refunded: 'Reembolso', chargeback: 'Chargeback',
  billet_created: 'Boleto gerado', pix_created: 'Pix gerado', order_rejected: 'Compra recusada',
  assinatura_invalida: 'Assinatura inválida (rejeitado)'
};

function toast(msg, erro = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = `toast visivel${erro ? ' erro' : ''}`;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, erro ? 5000 : 2800);
}
// Mensagens do Supabase/Postgres em português quando dá.
function textoErro(e) {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'E-mail ainda não confirmado. Confirme no Supabase (Authentication → Users).';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o Supabase. Confira a internet e o config.js.';
  if (/JWT expired/i.test(m)) return 'Sessão expirada. Entre de novo.';
  if (/Acesso negado/i.test(m)) return 'Acesso negado: esta conta não está na tabela admins.';
  return m;
}

// =============================================================================
//  Acesso aos dados: Supabase de verdade ou demonstração
// =============================================================================
function apiSupabase(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    demo: false,
    async sessao() { return ok(await sb.auth.getSession()).session; },
    async entrar(email, senha) { return ok(await sb.auth.signInWithPassword({ email, password: senha })).session; },
    async sair() { await sb.auth.signOut(); },
    aoMudarSessao(fn) { sb.auth.onAuthStateChange((evento, s) => fn(evento, s)); },
    async ehAdmin() { return ok(await sb.rpc('is_admin')) === true; },
    async resumo() { return ok(await sb.rpc('admin_resumo')); },
    async listar() { return ok(await sb.from('v_licencas').select('*').order('criado_em', { ascending: false }).limit(5000)); },
    async acao(id, acao, dias = null, motivo = null) { return ok(await sb.rpc('admin_acao', { p_id: id, p_acao: acao, p_dias: dias, p_motivo: motivo })); },
    async novaChave(id) { return ok(await sb.rpc('admin_nova_chave', { p_id: id })); },
    async criar(d) {
      return ok(await sb.rpc('admin_criar_licenca', {
        p_email: d.email, p_plano: d.plano, p_nome: d.nome, p_dias: d.dias, p_observacao: d.obs
      }));
    },
    async historico(id) {
      return ok(await sb.from('licenca_eventos').select('*').eq('licenca_id', id).order('em', { ascending: false }).limit(50));
    },
    async eventosWebhook() {
      return ok(await sb.from('eventos_webhook').select('id,tipo,acao,email,processado,erro,recebido_em,licenca_id')
        .order('recebido_em', { ascending: false }).limit(30));
    },
    async payloadWebhook(id) { return ok(await sb.from('eventos_webhook').select('payload').eq('id', id).single()).payload; }
  };
}

// Demonstração: mesma regra da migration, em memória.
function apiDemo() {
  const chaveDemo = () => { const a = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; const p = () => Array.from({ length: 4 }, () => a[Math.floor(Math.random() * 32)]).join(''); return `SR-${p()}-${p()}-${p()}`; };
  const cfg = { preco_mensal: 19, preco_anual: 149, preco_vitalicio: 1788, vagas_vitalicio: 20, max_dispositivos: 2, dias_teste: 7 };
  const agora = Date.now();
  const iso = t => t && new Date(t).toISOString();
  const nomes = ['Loja do Zé', 'Ferragens Silva', 'Casa & Obra', 'Mega Ferramentas', 'Ana Paula', 'Bruno Lima', 'Carla Souza', 'Distribuidora Norte', 'Eletro Max', 'Fábio Rocha', 'Gabi Store', 'Henrique Alves', 'Império das Ferramentas', 'João Pedro', 'Kátia Moreira', 'Luz & Cia'];
  let seq = 0;
  const lic = nomes.map((n, i) => {
    const plano = i % 5 === 0 ? 'vitalicio' : i % 3 === 0 ? 'anual' : 'mensal';
    const criado = agora - (60 - i * 3) * DIA;
    const valido = plano === 'vitalicio' ? null : criado + (plano === 'anual' ? 365 : 30) * DIA;
    return {
      id: `d${++seq}`, nome: n, email: `${n.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}@exemplo.com`,
      plano, status: i === 7 ? 'bloqueado' : i === 11 ? 'cancelado' : i === 13 ? 'reembolsado' : 'ativo',
      valido_ate: iso(valido), atrasado_desde: i === 4 ? iso(agora - DIA) : null,
      kiwify_order_id: `27c0${1000 + i}-demo`, kiwify_subscription_id: plano === 'vitalicio' ? null : `86d2${1000 + i}-demo`,
      dispositivos: Array.from({ length: i % 3 }, (_, k) => ({ id: `disp${i}${k}`.padEnd(32, '0'), primeiro_uso: iso(criado), ultimo_uso: iso(agora - k * DIA) })),
      observacao: null, criado_em: iso(criado), chave: chaveDemo()
    };
  });
  const eventos = {}; lic.forEach(l => { eventos[l.id] = [{ acao: 'kiwify_aprovada', detalhe: { plano: l.plano }, em: l.criado_em }]; });
  const webhooks = lic.slice(-8).reverse().map((l, i) => ({
    id: 100 - i, tipo: i === 2 ? 'subscription_renewed' : i === 5 ? 'billet_created' : 'order_approved',
    acao: i === 5 ? 'ignorado' : i === 2 ? 'renovada' : 'aprovada', email: l.email,
    processado: i !== 3, erro: i === 3 ? 'plano desconhecido (frequência weekly)' : null, recebido_em: iso(agora - i * 7 * 36e5), licenca_id: l.id
  }));
  const situacao = l => ['reembolsado', 'bloqueado', 'expirado'].includes(l.status) ? l.status
    : l.valido_ate && new Date(l.valido_ate) < new Date() ? 'expirado' : l.status;
  const view = l => {
    const s = situacao(l);
    return { ...l, situacao: s, tem_pro: s === 'ativo' || s === 'cancelado', qtd_dispositivos: l.dispositivos.length,
      ultimo_uso: l.dispositivos.map(d => d.ultimo_uso).sort().pop() || null };
  };
  const espera = () => new Promise(r => setTimeout(r, 150));
  return {
    demo: true,
    async sessao() { return sessionStorage.getItem('sr-demo') ? { user: { email: 'voce@exemplo.com' } } : null; },
    async entrar() { sessionStorage.setItem('sr-demo', '1'); return { user: { email: 'voce@exemplo.com' } }; },
    async sair() { sessionStorage.removeItem('sr-demo'); },
    aoMudarSessao() {},
    async ehAdmin() { return true; },
    async resumo() {
      await espera();
      const v = lic.map(view), pro = v.filter(l => l.tem_pro);
      const vit = lic.filter(l => l.plano === 'vitalicio' && l.status !== 'reembolsado').length;
      const at = p => v.filter(l => l.situacao === 'ativo' && l.plano === p).length;
      return {
        ativos: pro.filter(l => l.plano !== 'teste').length, ativos_mensal: pro.filter(l => l.plano === 'mensal').length,
        ativos_anual: pro.filter(l => l.plano === 'anual').length, ativos_vitalicio: pro.filter(l => l.plano === 'vitalicio').length,
        testes: pro.filter(l => l.plano === 'teste').length, cancelados: v.filter(l => l.situacao === 'cancelado').length,
        atrasados: pro.filter(l => l.atrasado_desde).length,
        receita_mensal: at('mensal') * cfg.preco_mensal + at('anual') * cfg.preco_anual / 12,
        vitalicios: vit, vagas_vitalicio: cfg.vagas_vitalicio, vagas_restantes: Math.max(cfg.vagas_vitalicio - vit, 0),
        expiram_7d: pro.filter(l => l.valido_ate && new Date(l.valido_ate) - agora < 7 * DIA).length,
        total: v.length, max_dispositivos: cfg.max_dispositivos
      };
    },
    async listar() { await espera(); return lic.map(view).sort((a, b) => b.criado_em.localeCompare(a.criado_em)); },
    async acao(id, acao, dias, motivo) {
      await espera();
      const l = lic.find(x => x.id === id); const det = { motivo };
      if (acao === 'liberar') { l.status = 'ativo'; l.atrasado_desde = null; if (l.valido_ate && new Date(l.valido_ate) < new Date()) l.valido_ate = iso(Date.now() + (dias || 30) * DIA); }
      else if (acao === 'bloquear') l.status = 'bloqueado';
      else if (acao === 'estender') {
        if (!l.valido_ate) throw new Error('Esta licença já é vitalícia');
        det.dias = dias; l.valido_ate = iso(Math.max(new Date(l.valido_ate), Date.now()) + dias * DIA);
      } else if (acao === 'vitalicio') { l.valido_ate = null; l.plano = 'vitalicio'; }
      else if (acao === 'resetar') { det.removidos = l.dispositivos.length; l.dispositivos = []; }
      eventos[id].unshift({ acao, detalhe: det, em: iso(Date.now()) });
      return view(l);
    },
    async criar(d) {
      await espera();
      const email = String(d.email || '').trim().toLowerCase();
      if (lic.some(l => l.email === email)) throw new Error(`Já existe uma licença para ${email}`);
      const dias = d.plano === 'vitalicio' ? null : d.dias || (d.plano === 'teste' ? cfg.dias_teste : d.plano === 'anual' ? 365 : 30);
      const l = { id: `d${++seq}`, nome: d.nome || null, email, plano: d.plano, status: 'ativo', valido_ate: dias ? iso(Date.now() + dias * DIA) : null,
        atrasado_desde: null, kiwify_order_id: null, kiwify_subscription_id: null, dispositivos: [], observacao: d.obs || null, criado_em: iso(Date.now()), chave: chaveDemo() };
      lic.push(l); eventos[l.id] = [{ acao: 'criar', detalhe: { plano: l.plano }, em: l.criado_em }];
      return view(l);
    },
    async historico(id) { await espera(); return eventos[id]; },
    async novaChave(id) {
      await espera();
      const l = lic.find(x => x.id === id); l.chave = chaveDemo(); l.dispositivos = [];
      eventos[id].unshift({ acao: 'nova_chave', detalhe: null, em: iso(Date.now()) });
      return view(l);
    },
    async eventosWebhook() { await espera(); return webhooks; },
    async payloadWebhook(id) { return { webhook_event_type: webhooks.find(w => w.id === id)?.tipo, demo: true }; }
  };
}

// =============================================================================
//  Estado e telas
// =============================================================================
const E = { api: null, licencas: [], webhooks: [], resumo: null, filtroSit: 'todas', filtroPlano: '', busca: '' };

function mostrarLogin(aviso = '') {
  $('#tela-app').hidden = true;
  $('#tela-login').hidden = false;
  $('#login-aviso').innerHTML = aviso;
  $('#form-login [name=email]').focus();
}

async function abrirPainel(sessao) {
  if (!(await E.api.ehAdmin())) {
    await E.api.sair();
    mostrarLogin('');
    $('#login-msg').textContent = 'Esta conta não é administradora. Veja o passo "Criar o seu usuário admin" no LEIA-ME.md.';
    return;
  }
  $('#tela-login').hidden = true;
  $('#tela-app').hidden = false;
  $('#usuario').textContent = sessao?.user?.email || '';
  $('#selo-demo').hidden = !E.api.demo;
  await carregar();
}

async function carregar() {
  $('#btn-recarregar').disabled = true;
  try {
    const [resumo, licencas, webhooks] = await Promise.all([E.api.resumo(), E.api.listar(), E.api.eventosWebhook()]);
    Object.assign(E, { resumo, licencas, webhooks });
    renderCards(); renderTabela(); renderWebhooks();
  } catch (e) {
    toast(textoErro(e), true);
    if (/JWT|sess/i.test(e?.message || '')) mostrarLogin();
  } finally { $('#btn-recarregar').disabled = false; }
}

function renderCards() {
  const r = E.resumo;
  $('#c-ativos').textContent = r.ativos.toLocaleString('pt-BR');
  $('#c-ativos-sub').textContent = [`${r.ativos_mensal} mensal`, `${r.ativos_anual} anual`, `${r.ativos_vitalicio} fundador`,
    r.testes ? `${r.testes} teste${r.testes === 1 ? '' : 's'} (fora da conta)` : '', r.atrasados ? `${r.atrasados} com pagamento atrasado` : ''].filter(Boolean).join(' · ');
  $('#c-receita').textContent = reais(r.receita_mensal);
  $('#c-vagas').textContent = r.vagas_restantes;
  $('#c-vagas-de').textContent = `de ${r.vagas_vitalicio}`;
  const pct = r.vagas_vitalicio ? Math.min(100, (r.vitalicios / r.vagas_vitalicio) * 100) : 0;
  const med = $('#c-vagas-medidor');
  med.querySelector('span').style.width = `${pct}%`;
  med.setAttribute('aria-valuemax', r.vagas_vitalicio); med.setAttribute('aria-valuenow', r.vitalicios);
  $('#c-vagas-sub').textContent = `${r.vitalicios} vendida${r.vitalicios === 1 ? '' : 's'}${r.vitalicios > r.vagas_vitalicio ? ' (passou do limite!)' : ''}`;
  $('#c-vencem').textContent = r.expiram_7d;
}

const FILTROS = [['todas', 'Todas'], ['ativo', 'Ativas'], ['cancelado', 'Canceladas'], ['expirado', 'Expiradas'], ['bloqueado', 'Bloqueadas'], ['reembolsado', 'Reembolsadas']];

function filtradas() {
  const t = E.busca.trim().toLowerCase();
  return E.licencas.filter(l =>
    (E.filtroSit === 'todas' || l.situacao === E.filtroSit) &&
    (!E.filtroPlano || l.plano === E.filtroPlano) &&
    (!t || [l.email, l.nome, l.kiwify_order_id, l.kiwify_subscription_id, l.observacao].some(v => String(v || '').toLowerCase().includes(t))));
}

function validadeHtml(l) {
  if (!l.valido_ate) return '<span class="validade">Vitalícia</span>';
  const dias = Math.ceil((new Date(l.valido_ate) - Date.now()) / DIA);
  const nota = dias < 0 ? `venceu há ${-dias} dia${dias === -1 ? '' : 's'}` : dias === 0 ? 'vence hoje' : `em ${dias} dia${dias === 1 ? '' : 's'}`;
  return `<span class="validade">${data(l.valido_ate)}<small class="${dias <= 7 && l.tem_pro ? 'alerta' : ''}">${nota}</small></span>`;
}

const maxDisp = () => E.resumo?.max_dispositivos ?? 2;
const seloSit = l => `<span class="st ${esc(l.situacao)}" title="${esc(DICA_SIT[l.situacao] || '')}">${esc(NOME_SIT[l.situacao] || l.situacao)}</span>`
  + (l.atrasado_desde && l.tem_pro ? '<span class="st atrasado" title="Pagamento atrasado: Pro mantido pela tolerância">Atrasado</span>' : '');

function renderTabela() {
  // Chips com a contagem (respeitando o plano, para bater com a tabela).
  const base = E.licencas.filter(l => (!E.filtroPlano || l.plano === E.filtroPlano));
  $('#chips').innerHTML = FILTROS.map(([v, t]) => {
    const n = v === 'todas' ? base.length : base.filter(l => l.situacao === v).length;
    return `<button type="button" class="chip-f" data-sit="${v}" aria-pressed="${E.filtroSit === v}">${t}<span class="n">${n}</span></button>`;
  }).join('');

  const lista = filtradas();
  $('#linhas').innerHTML = lista.length ? lista.map(l => `
    <tr data-id="${esc(l.id)}">
      <td class="cliente"><b>${esc(l.email)}</b><span>${esc(l.nome || '')}</span></td>
      <td><span class="plano ${esc(l.plano)}">${esc(NOME_PLANO[l.plano] || l.plano)}</span></td>
      <td><div class="sts">${seloSit(l)}</div></td>
      <td>${validadeHtml(l)}</td>
      <td class="dir">${l.qtd_dispositivos}/${maxDisp()}</td>
      <td>${l.ultimo_uso ? dataHora(l.ultimo_uso) : '<span class="muted">nunca</span>'}</td>
      <td>${data(l.criado_em)}</td>
      <td><div class="acoes">
        ${['bloqueado', 'reembolsado', 'expirado'].includes(l.situacao)
          ? '<button class="btn peq" data-acao="liberar">Liberar</button>'
          : '<button class="btn peq perigo" data-acao="bloquear">Bloquear</button>'}
        <button class="btn peq" data-acao="estender"${l.valido_ate ? '' : ' disabled title="Licença vitalícia"'}>Estender</button>
        <button class="btn peq" data-acao="resetar"${l.qtd_dispositivos ? '' : ' disabled title="Nenhum computador ativado"'}>Resetar</button>
        <button class="btn peq" data-acao="detalhes" title="Detalhes e histórico">⋯</button>
      </div></td>
    </tr>`).join('')
    : `<tr><td colspan="8" class="vazio">${E.licencas.length ? 'Nenhuma licença com esses filtros.' : 'Nenhuma licença ainda. Clique em <b>+ Nova licença</b> ou faça uma compra de teste na Kiwify.'}</td></tr>`;
  $('#contagem').textContent = `${lista.length} de ${E.licencas.length} licença${E.licencas.length === 1 ? '' : 's'}`;
}

function renderWebhooks() {
  const w = E.webhooks;
  $('#webhooks').innerHTML = w.length ? w.map(ev => {
    const st = ev.processado === true ? (ev.erro ? 'aviso' : 'ok') : ev.processado === false ? 'erro' : 'pendente';
    const rot = { ok: 'OK', aviso: 'OK com aviso', erro: 'Erro', pendente: 'Processando' }[st];
    return `<tr data-wh="${ev.id}">
      <td>${dataHora(ev.recebido_em)}</td>
      <td><b>${esc(NOME_EVENTO[ev.tipo] || ev.tipo || '—')}</b>${ev.acao === 'ignorado' ? ' <span class="muted pequeno">(ignorado)</span>' : ''}</td>
      <td>${esc(ev.email || '—')}</td>
      <td><span class="wh ${st}">${rot}</span>${ev.erro ? `<small class="wh-erro">${esc(ev.erro)}</small>` : ''}</td>
      <td class="dir"><button class="btn peq" data-json="${ev.id}">Ver JSON</button></td>
    </tr>`;
  }).join('') : '<tr><td colspan="5" class="vazio">Nenhum evento recebido ainda.</td></tr>';
}

// ---------- diálogos ----------
function dialogo(html, aoConfirmar) {
  const dlg = $('#dlg'), f = $('#dlg-form');
  f.innerHTML = html;
  // Usa o submit do formulário (method="dialog") e não o evento "close" do
  // <dialog>, que não dispara de forma confiável em todos os navegadores.
  f.onsubmit = e => {
    if (e.submitter?.value !== 'ok') return;
    const fd = new FormData(f);
    setTimeout(() => aoConfirmar?.(fd)); // depois de o diálogo fechar
  };
  dlg.showModal();
  f.querySelector('input:not([type=radio]), textarea, select')?.focus();
  return f;
}
const botoes = (ok, perigo = false) => `<div class="dlg-acoes"><button class="btn" value="cancelar" formnovalidate>Cancelar</button><button class="btn ${perigo ? 'perigo' : 'primario'}" value="ok">${esc(ok)}</button></div>`;
const quem = l => `<b>${esc(l.email)}</b>${l.nome ? ` · ${esc(l.nome)}` : ''}`;

async function executar(l, acao, dias = null, motivo = null, sucesso = 'Feito.') {
  try {
    const nova = await E.api.acao(l.id, acao, dias, motivo);
    const i = E.licencas.findIndex(x => x.id === l.id);
    if (i >= 0 && nova) E.licencas[i] = nova;
    renderTabela();
    E.resumo = await E.api.resumo(); renderCards();
    toast(sucesso);
  } catch (e) { toast(textoErro(e), true); }
}

function acaoLiberar(l) {
  const vencida = l.valido_ate && new Date(l.valido_ate) < new Date();
  dialogo(`<h2>Liberar licença</h2><p class="sub-dlg">${quem(l)}</p>
    ${l.situacao === 'reembolsado' ? '<p class="muted pequeno"><b>Atenção:</b> esta compra foi reembolsada na Kiwify.</p>' : ''}
    ${vencida ? `<p class="muted pequeno">Ela está vencida desde ${data(l.valido_ate)}. Ao liberar, ganha a validade abaixo a partir de hoje:</p>
      <div class="opcoes"><label><input type="radio" name="dias" value="30" checked> 30 dias</label><label><input type="radio" name="dias" value="365"> 365 dias</label><label><input type="radio" name="dias" value="7"> 7 dias</label></div>`
      : '<p class="muted pequeno">O Pro volta na próxima verificação da extensão (o cliente pode forçar abrindo a página de licença).</p>'}
    ${botoes('Liberar')}`,
  fd => executar(l, 'liberar', fd.get('dias') ? Number(fd.get('dias')) : null, null, 'Licença liberada.'));
}

function acaoBloquear(l) {
  dialogo(`<h2>Bloquear licença</h2><p class="sub-dlg">${quem(l)}</p>
    <p class="muted pequeno">A extensão do cliente volta para o plano Grátis na próxima verificação (até 24 h). Dá para liberar de novo depois.</p>
    <label class="campo"><span>Motivo (fica no histórico)</span><input type="text" name="motivo" placeholder="Ex.: e-mail compartilhado"></label>
    ${botoes('Bloquear', true)}`,
  fd => executar(l, 'bloquear', null, fd.get('motivo') || null, 'Licença bloqueada.'));
}

function acaoEstender(l) {
  const f = dialogo(`<h2>Estender validade</h2><p class="sub-dlg">${quem(l)} · vence ${data(l.valido_ate)}</p>
    <div class="opcoes">
      <label><input type="radio" name="op" value="7" checked> +7 dias</label>
      <label><input type="radio" name="op" value="30"> +30 dias</label>
      <label><input type="radio" name="op" value="365"> +365 dias</label>
      <label><input type="radio" name="op" value="outro"> Outro</label>
      <label><input type="radio" name="op" value="vitalicio"> Vitalícia</label>
    </div>
    <label class="campo" id="campo-dias" hidden><span>Quantos dias</span><input type="number" name="dias" min="1" max="3650" value="15"></label>
    <p class="muted pequeno" id="prev-validade"></p>
    <label class="campo"><span>Motivo (opcional)</span><input type="text" name="motivo" placeholder="Ex.: cortesia, problema técnico"></label>
    ${botoes('Aplicar')}`,
  fd => {
    const op = fd.get('op');
    if (op === 'vitalicio') return executar(l, 'vitalicio', null, fd.get('motivo') || null, 'Licença agora é vitalícia.');
    const dias = op === 'outro' ? Number(fd.get('dias')) : Number(op);
    if (!(dias >= 1 && dias <= 3650)) { toast('Informe de 1 a 3650 dias.', true); return; }
    executar(l, 'estender', dias, fd.get('motivo') || null, `Validade estendida em ${dias} dias.`);
  });
  const prev = () => {
    const op = f.querySelector('[name=op]:checked').value;
    f.querySelector('#campo-dias').hidden = op !== 'outro';
    const dias = op === 'outro' ? Number(f.querySelector('[name=dias]').value) : Number(op);
    f.querySelector('#prev-validade').textContent = op === 'vitalicio' ? 'A licença não vence mais (vira plano Fundador, mas não ocupa vaga da Kiwify).'
      : dias > 0 ? `Nova validade: ${data(Math.max(new Date(l.valido_ate), Date.now()) + dias * DIA)}` : '';
  };
  f.addEventListener('change', prev); f.addEventListener('input', prev); prev();
}

function acaoResetar(l) {
  dialogo(`<h2>Resetar computadores</h2><p class="sub-dlg">${quem(l)}</p>
    <p class="muted pequeno">Apaga os ${l.qtd_dispositivos} navegador(es) onde o e-mail foi ativado. O cliente pode ativar de novo em até ${maxDisp()}. Use quando ele trocar de computador.</p>
    ${botoes('Resetar', true)}`,
  () => executar(l, 'resetar', null, null, 'Computadores resetados.'));
}

async function acaoDetalhes(l) {
  const f = dialogo(`<h2>${esc(l.email)}</h2><p class="sub-dlg">Carregando…</p>${botoes('Fechar')}`);
  try {
    const hist = await E.api.historico(l.id);
    const disp = Array.isArray(l.dispositivos) ? l.dispositivos : [];
    f.innerHTML = `<h2>${esc(l.email)}</h2><p class="sub-dlg">${seloSit(l)}</p>
      <ul class="lista-det">
        <li><span>Nome</span><span>${esc(l.nome || '—')}</span></li>
        <li><span>Plano</span><span>${esc(NOME_PLANO[l.plano] || l.plano)}</span></li>
        <li><span>Chave</span><span><b class="mono">${esc(l.chave || '—')}</b>
          <button type="button" class="btn peq" id="det-copiar">Copiar e-mail + chave</button>
          <button type="button" class="btn peq perigo" id="det-trocar">Trocar chave</button></span></li>
        <li><span>Validade</span><span>${l.valido_ate ? dataHora(l.valido_ate) : 'Vitalícia'}</span></li>
        ${l.atrasado_desde ? `<li><span>Pagamento atrasado desde</span><span>${dataHora(l.atrasado_desde)}</span></li>` : ''}
        <li><span>Pedido Kiwify</span><span class="mono">${esc(l.kiwify_order_id || '—')}</span></li>
        <li><span>Assinatura Kiwify</span><span class="mono">${esc(l.kiwify_subscription_id || '—')}</span></li>
        <li><span>Criada</span><span>${dataHora(l.criado_em)}</span></li>
        ${l.observacao ? `<li><span>Observação</span><span>${esc(l.observacao)}</span></li>` : ''}
      </ul>
      <h3>Computadores (${disp.length}/${maxDisp()})</h3>
      ${disp.length ? `<ul class="lista-det">${disp.map(x => `<li><span class="mono">${esc(String(x.id).slice(0, 10))}…</span><span>desde ${data(x.primeiro_uso)} · último uso ${dataHora(x.ultimo_uso)}</span></li>`).join('')}</ul>` : '<p class="muted pequeno">Nenhum.</p>'}
      <h3>Histórico</h3>
      <ul class="lista-det">${hist.map(ev => `<li><span>${esc(NOME_ACAO[ev.acao] || ev.acao)}${ev.detalhe?.dias ? ` (+${ev.detalhe.dias} dias)` : ''}${ev.detalhe?.motivo ? ` · ${esc(ev.detalhe.motivo)}` : ''}${ev.detalhe?.aviso ? ` · <b>${esc(ev.detalhe.aviso)}</b>` : ''}</span><span>${dataHora(ev.em)}</span></li>`).join('') || '<li>Sem eventos.</li>'}</ul>
      <div class="dlg-acoes"><button class="btn primario" value="cancelar">Fechar</button></div>`;
    // Texto pronto para mandar ao cliente quando o e-mail automático não estiver ligado.
    f.querySelector('#det-copiar').onclick = async () => {
      const txt = `Olá${l.nome ? `, ${l.nome.split(' ')[0]}` : ''}! Para ativar o Shopping Radar Pro, abra a extensão, clique em "Desbloquear versão Pro" e use:\nE-mail: ${l.email}\nChave: ${l.chave}\nVale para até ${maxDisp()} computadores.`;
      try { await navigator.clipboard.writeText(txt); toast('Copiado. É só colar na resposta ao cliente.'); } catch (_) { toast('Não deu para copiar.', true); }
    };
    f.querySelector('#det-trocar').onclick = async () => {
      if (!confirm(`Trocar a chave de ${l.email}?\n\nA chave antiga para de funcionar e os computadores ativados são liberados. Mande a chave nova para o cliente.`)) return;
      try {
        const nova = await E.api.novaChave(l.id);
        const i = E.licencas.findIndex(x => x.id === l.id);
        if (i >= 0 && nova) E.licencas[i] = nova;
        renderTabela();
        toast('Chave trocada.');
        $('#dlg').close();
        acaoDetalhes(nova || l);
      } catch (e) { toast(textoErro(e), true); }
    };
  } catch (e) { $('#dlg').close(); toast(textoErro(e), true); }
}

async function verJson(id) {
  const f = dialogo(`<h2>Evento #${id}</h2><p class="sub-dlg">Carregando…</p>${botoes('Fechar')}`);
  try {
    const p = await E.api.payloadWebhook(id);
    f.innerHTML = `<h2>Evento #${id}</h2><p class="sub-dlg">JSON exatamente como a Kiwify enviou.</p>
      <pre class="json">${esc(JSON.stringify(p, null, 2))}</pre>
      <div class="dlg-acoes"><button type="button" class="btn" data-copiar-json>Copiar</button><button class="btn primario" value="cancelar">Fechar</button></div>`;
    f.querySelector('[data-copiar-json]').onclick = () => copiar(JSON.stringify(p, null, 2), 'JSON copiado.');
  } catch (e) { $('#dlg').close(); toast(textoErro(e), true); }
}

function novaLicenca() {
  const r = E.resumo;
  const f = dialogo(`<h2>Nova licença</h2><p class="sub-dlg">Para testes, cortesias ou vendas fora da Kiwify. O cliente ativa digitando este e-mail na extensão.</p>
    <label class="campo"><span>E-mail do cliente</span><input type="email" name="email" required maxlength="254"></label>
    <div class="linha">
      <label class="campo"><span>Plano</span><select name="plano">
        <option value="teste">Teste (${r?.dias_teste ?? 7} dias, fora da receita)</option>
        <option value="mensal">Mensal</option><option value="anual">Anual</option>
        <option value="vitalicio">Fundador (${r?.vagas_restantes ?? '?'} vagas)</option></select></label>
      <label class="campo" id="campo-dias-nova"><span>Validade (dias)</span><input type="number" name="dias" min="1" max="3650" value="7"></label>
    </div>
    <label class="campo"><span>Nome (opcional)</span><input type="text" name="nome" maxlength="120"></label>
    <label class="campo"><span>Observação (opcional)</span><input type="text" name="obs" placeholder="Ex.: cortesia para parceiro"></label>
    ${botoes('Criar licença')}`,
  async fd => {
    try {
      const plano = fd.get('plano');
      const l = await E.api.criar({
        plano, email: fd.get('email'), nome: fd.get('nome'), obs: fd.get('obs'),
        dias: plano === 'vitalicio' ? null : Number(fd.get('dias')) || null
      });
      E.licencas.unshift(l); renderTabela();
      E.resumo = await E.api.resumo(); renderCards();
      toast(`Licença criada. O cliente ativa com ${l.email}.`);
    } catch (e) { toast(textoErro(e), true); }
  });
  const plano = f.querySelector('[name=plano]');
  plano.onchange = () => {
    f.querySelector('#campo-dias-nova').hidden = plano.value === 'vitalicio';
    f.querySelector('[name=dias]').value = { teste: r?.dias_teste ?? 7, mensal: 30, anual: 365 }[plano.value] || 30;
  };
}

async function copiar(texto, ok = 'Copiado.') {
  try { await navigator.clipboard.writeText(texto); toast(ok); }
  catch { prompt('Copie:', texto); }
}

// ---------- eventos ----------
document.addEventListener('click', e => {
  const j = e.target.closest('[data-json]');
  if (j) { verJson(Number(j.dataset.json)); return; }
  const chip = e.target.closest('[data-sit]');
  if (chip) { E.filtroSit = chip.dataset.sit; renderTabela(); return; }
  const b = e.target.closest('[data-acao]');
  if (!b || b.disabled) return;
  const l = E.licencas.find(x => x.id === b.closest('tr')?.dataset.id);
  if (!l) return;
  ({ liberar: acaoLiberar, bloquear: acaoBloquear, estender: acaoEstender, resetar: acaoResetar, detalhes: acaoDetalhes })[b.dataset.acao]?.(l);
});
$('#busca').addEventListener('input', e => { E.busca = e.target.value; renderTabela(); });
$('#filtro-plano').addEventListener('change', e => { E.filtroPlano = e.target.value; renderTabela(); });
$('#btn-nova').addEventListener('click', novaLicenca);
$('#btn-recarregar').addEventListener('click', carregar);
$('#btn-sair').addEventListener('click', async () => { await E.api.sair(); E.licencas = []; mostrarLogin(); });

$('#form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(e.target), btn = $('#btn-entrar');
  btn.disabled = true; btn.textContent = 'Entrando…'; $('#login-msg').textContent = '';
  try { await abrirPainel(await E.api.entrar(fd.get('email').trim(), fd.get('senha'))); }
  catch (err) { $('#login-msg').textContent = textoErro(err); }
  finally { btn.disabled = false; btn.textContent = 'Entrar'; }
});

// ---------- início ----------
(async function iniciar() {
  const cfg = window.SR_ADMIN_CONFIG || {};
  const demo = new URLSearchParams(location.search).has('demo');
  if (demo) E.api = apiDemo();
  else if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    mostrarLogin('Falta configurar: preencha <code>config.js</code> com a URL e a chave pública do Supabase. Ou abra com <a href="?demo=1">?demo=1</a> para ver a demonstração.');
    $('#btn-entrar').disabled = true;
    return;
  } else if (!window.supabase?.createClient) {
    mostrarLogin('Não foi possível carregar a biblioteca do Supabase. Confira a internet.');
    $('#btn-entrar').disabled = true;
    return;
  } else E.api = apiSupabase(cfg);

  E.api.aoMudarSessao((evento) => { if (evento === 'SIGNED_OUT') mostrarLogin(); });
  try {
    const s = await E.api.sessao();
    if (s) await abrirPainel(s); else mostrarLogin(demo ? 'Demonstração: entre com qualquer e-mail e senha.' : '');
  } catch (e) { mostrarLogin(); $('#login-msg').textContent = textoErro(e); }
})();
