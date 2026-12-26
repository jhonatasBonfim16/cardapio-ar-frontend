// painel.js — tela da equipe (garçom, cozinha, caixa, admin e dono). Depende de config.js.
// Toda regra de verdade está na API; aqui só se mostram os botões da função de cada pessoa.
const $ = (id) => document.getElementById(id);
const CHAVE = 'painel_sessao';
let sessao = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
let conhecidos = null, somLigado = false, audio = null, timer = null;

const FUNCAO = { garcom: 'Garçom', cozinha: 'Cozinha', caixa: 'Caixa', admin: 'Administração', dono: 'Dono' };
const PODE = {
    garcom: ['enviado', 'cancelado'],
    cozinha: ['recebido', 'em_preparo', 'aguardando_pagamento', 'cancelado'],
    caixa: ['pago', 'cancelado'],
};
const ACOES = {
    aguardando_confirmacao: [['enviado', 'Confirmar'], ['cancelado', 'Cancelar']],
    enviado: [['recebido', 'Receber'], ['cancelado', 'Cancelar']],
    recebido: [['em_preparo', 'Iniciar preparo'], ['cancelado', 'Cancelar']],
    em_preparo: [['aguardando_pagamento', 'Pronto'], ['cancelado', 'Cancelar']],
    aguardando_pagamento: [['pago', 'Marcar como pago'], ['cancelado', 'Cancelar']],
};
const MOTIVOS = [['suspeito', 'Suspeito (ninguém na mesa)'], ['cliente_desistiu', 'Cliente desistiu'],
['sem_ingrediente', 'Sem ingrediente'], ['erro_no_pedido', 'Erro no pedido'], ['outro', 'Outro']];
const reais = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;

// monta elementos sem innerHTML: texto vindo da API nunca é lido como HTML
function el(tag, props = {}, ...filhos) {
    const { dataset, ...resto } = props; // dataset não pode ser atribuído direto
    const e = Object.assign(document.createElement(tag), resto);
    if (dataset) Object.assign(e.dataset, dataset);
    e.append(...filhos);
    return e;
}

async function api(metodo, caminho, corpo) {
    const resposta = await fetch(API_PRODUCAO + caminho, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...CABECALHOS_API, ...(sessao ? { Authorization: `Bearer ${sessao.token}` } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let dados = {};
    try { dados = await resposta.json(); } catch (e) { /* sem corpo */ }
    return { ok: resposta.ok, status: resposta.status, dados };
}

// ---------- entrar e sair ----------
$('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('erro-login').textContent = '';
    const r = await api('POST', '/api/usuario/login', { email: $('email').value.trim(), password: $('senha').value });
    if (!r.ok) { $('erro-login').textContent = r.dados.message || 'Não foi possível entrar.'; return; }
    if (r.dados.usuario.papel === 'cliente') { $('erro-login').textContent = 'Esta área é só para a equipe.'; return; }
    sessao = { token: r.dados.token, papel: r.dados.usuario.papel, nome: r.dados.usuario.nome };
    sessionStorage.setItem(CHAVE, JSON.stringify(sessao));
    $('senha').value = '';
    abrirPainel();
});

function sair() {
    sessionStorage.removeItem(CHAVE);
    sessao = null; conhecidos = null;
    clearInterval(timer);
    $('tela-login').hidden = false; $('tela-painel').hidden = true; $('acoes-topo').hidden = true;
    $('funcao').textContent = 'Equipe';
}
$('btn-sair').addEventListener('click', sair);

// ---------- som (o navegador só libera depois de um toque) ----------
// ---------- som (o navegador só libera depois de um toque) ----------
function atualizarVisualBotaoSom() {
    const btn = $('btn-som');
    if (!btn) return;
    if (somLigado) {
        btn.textContent = '🔔 Som ligado';
        btn.style.backgroundColor = '#2e7d32'; // Verde
        btn.style.borderColor = '#2e7d32';
        btn.style.color = '#ffffff';
        btn.style.animation = 'none';
    } else {
        btn.textContent = '🔇 Ativar som';
        btn.style.backgroundColor = '#ff5722'; // Laranja alerta
        btn.style.borderColor = '#ff5722';
        btn.style.color = '#ffffff';
        btn.style.animation = 'pulsar-alerta 1.8s infinite';
    }
}

// Aplica o visual inicial assim que a página abre
atualizarVisualBotaoSom();

$('btn-som').addEventListener('click', () => {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    somLigado = !somLigado;
    atualizarVisualBotaoSom();
    if (somLigado) apitar();
});



function apitar() {
    if (!somLigado || !audio) return;
    if (audio.state === 'suspended') audio.resume();

    const agora = audio.currentTime;
    // Acorde agradável (Dó5 -> Mi5 -> Sol5 -> Dó6) estilo sino de recepção/balcão
    const notas = [
        { freq: 523.25, inicio: 0.00, duracao: 0.9 },
        { freq: 659.25, inicio: 0.18, duracao: 1.0 },
        { freq: 783.99, inicio: 0.36, duracao: 1.2 },
        { freq: 1046.50, inicio: 0.54, duracao: 1.5 }
    ];

    notas.forEach(({ freq, inicio, duracao }) => {
        const osc = audio.createOscillator();
        const ganho = audio.createGain();

        osc.type = 'sine'; // Onda senoidal pura (suave, sem chiado)
        osc.frequency.setValueAtTime(freq, agora + inicio);

        // Ataque rápido e suavização longa (evita o estalo irritante)
        ganho.gain.setValueAtTime(0.001, agora + inicio);
        ganho.gain.linearRampToValueAtTime(0.18, agora + inicio + 0.03);
        ganho.gain.exponentialRampToValueAtTime(0.0001, agora + inicio + duracao);

        osc.connect(ganho);
        ganho.connect(audio.destination);

        osc.start(agora + inicio);
        osc.stop(agora + inicio + duracao);
    });
}


// ---------- fila ----------
function abrirPainel() {
    $('tela-login').hidden = true; $('tela-painel').hidden = false; $('acoes-topo').hidden = false;
    $('funcao').textContent = FUNCAO[sessao.papel] || 'Equipe';
    $('anotar').hidden = !['garcom', 'admin', 'dono', 'cozinha'].includes(sessao.papel);
    if (!$('anotar').hidden) carregarPratos();
    carregar();
    clearInterval(timer);
    timer = setInterval(carregar, 5000);
}

async function carregar() {
    const r = await api('GET', '/api/painel/pedidos');
    if (r.status === 401) { sair(); return; }
    if (!r.ok) { $('aviso').textContent = r.dados.message || 'Não foi possível atualizar a fila.'; return; }
    $('aviso').textContent = '';

    const ids = r.dados.map(p => p.numero);
    if (conhecidos && ids.some(id => !conhecidos.includes(id))) apitar(); // chegou pedido novo
    conhecidos = ids;

    const fila = $('fila');
    fila.replaceChildren(...r.dados.map(cartao));
    if (r.dados.length === 0) fila.append(el('p', { className: 'sub', textContent: 'Nenhum pedido na fila.' }));
}

function cartao(p) {
    const minutos = Math.max(0, Math.round((Date.now() - new Date(p.criadoEm)) / 60000));
    const onde = p.tipo === 'mesa' ? `Mesa ${p.mesa}` : 'Entrega';
    const itens = el('ul', {}, ...p.itens.map(i => el('li', { textContent: `${i.quantidade}× ${i.nome}` })));
    const c = el('article', { className: 'cartao' },
        el('h3', { textContent: `#${p.numero} · ${onde}` }),
        el('span', { className: 'etiqueta', textContent: p.statusTexto }),
        el('small', { textContent: ` há ${minutos} min` }),
        itens);
    if (p.observacao) c.append(el('p', { textContent: `Obs.: ${p.observacao}` }));
    if (p.tipo === 'delivery') c.append(el('p', { textContent: `${p.endereco} · ${p.telefone} · paga com ${p.formaPagamento}` }));
    c.append(el('strong', { textContent: reais(p.total) }));

    const permitidas = PODE[sessao.papel];
    const botoes = el('div', { className: 'botoes' });
    for (const [novo, rotulo] of ACOES[p.status] || []) {
        if (permitidas && !permitidas.includes(novo)) continue;
        botoes.append(el('button', {
            className: novo === 'cancelado' ? 'btn btn-contorno' : 'btn btn-primario', type: 'button', textContent: rotulo,
            onclick: () => mudar(p.numero, novo),
        }));
    }
    c.append(botoes);
    return c;
}

function pedirMotivo() {
    const dialogo = $('dlg-cancelar');
    $('motivo').replaceChildren(...MOTIVOS.map(([v, t]) => el('option', { value: v, textContent: t })));
    return new Promise((resolver) => {
        dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'sim' ? $('motivo').value : null), { once: true });
        dialogo.showModal();
    });
}

async function mudar(id, status) {
    let motivo;
    if (status === 'cancelado') { motivo = await pedirMotivo(); if (!motivo) return; }
    const r = await api('PATCH', `/api/painel/pedidos/${id}/status`, { status, motivo });
    if (!r.ok) $('aviso').textContent = r.dados.message || 'Não foi possível mudar o pedido.';
    carregar();
}

// ---------- garçom: anotar pedido para uma mesa ----------
// A "sacola" do garçom: id do prato -> quantidade. Ao enviar, o pedido já nasce confirmado
// e vai direto para a cozinha (a API faz isso para quem é garçom).
let catalogo = [];
const sacola = new Map();
const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const paraNumero = (preco) => parseFloat(String(preco).replace(/[^\d.,]/g, '').replace(',', '.')) || 0;

async function carregarPratos() {
    const r = await api('GET', '/api/cardapio');
    catalogo = r.ok ? r.dados.map(p => ({ id: p.id, nome: p.nome, preco: paraNumero(p.preco) })) : [];
    desenharPratos();
}

function mudarQuantidade(id, delta) {
    const nova = Math.min(20, Math.max(0, (sacola.get(id) || 0) + delta));
    if (nova === 0) sacola.delete(id); else sacola.set(id, nova);
    desenharPratos();
    desenharResumo();
}

function desenharPratos() {
    const termo = semAcento($('busca').value.trim());
    const lista = catalogo.filter(p => semAcento(p.nome).includes(termo));
    $('pratos').replaceChildren(...lista.map(p => el('div', { className: 'linha-prato' },
        el('span', { textContent: `${p.nome} · ${reais(p.preco)}` }),
        el('div', { className: 'contador' },
            el('button', { type: 'button', className: 'btn btn-contorno', textContent: '−', title: `Tirar ${p.nome}`, onclick: () => mudarQuantidade(p.id, -1) }),
            el('span', { textContent: String(sacola.get(p.id) || 0) }),
            el('button', { type: 'button', className: 'btn btn-primario', textContent: '+', title: `Adicionar ${p.nome}`, onclick: () => mudarQuantidade(p.id, 1) })))));
    if (lista.length === 0) $('pratos').append(el('p', { className: 'sub', textContent: 'Nenhum prato encontrado.' }));
}

function desenharResumo() {
    let total = 0;
    const linhas = [];
    for (const [id, quantidade] of sacola) {
        const prato = catalogo.find(p => p.id === id);
        if (!prato) continue;
        total += prato.preco * quantidade;
        linhas.push(el('li', { textContent: `${quantidade}× ${prato.nome}` }));
    }
    $('resumo').replaceChildren(...linhas);
    $('total-anotar').textContent = linhas.length ? `Total (prévia): ${reais(total)}` : 'Nenhum item ainda.';
}

$('busca').addEventListener('input', desenharPratos);

$('form-anotar').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('erro-anotar').textContent = '';
    const itens = [...sacola].map(([id, quantidade]) => ({ id, quantidade }));
    if (itens.length === 0) { $('erro-anotar').textContent = 'Adicione ao menos um prato.'; return; }
    const r = await api('POST', '/api/painel/pedidos/mesa', { mesa: Number($('mesa').value), itens, observacao: $('obs').value });
    if (!r.ok) { $('erro-anotar').textContent = r.dados.message || 'Não foi possível anotar.'; return; }
    sacola.clear();
    $('form-anotar').reset();
    $('anotar').open = false;
    desenharPratos();
    desenharResumo();
    carregar();
});

if (sessao) abrirPainel();