// cozinha.js — painel da cozinha: pedidos em colunas, aviso sonoro e lista guardada para quando a rede cair.
// Depende de config.js. Só entra quem tem login de cozinha (ou admin/dono). A regra de verdade está na API.
const $ = (id) => document.getElementById(id);
const CHAVE_SESSAO = 'painel_sessao';
const CHAVE_CACHE = `cozinha_cache_${RESTAURANTE}`;
const sessao = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO) || 'null');
const ACOES = { enviado: [['recebido', 'Receber']], recebido: [['em_preparo', 'Iniciar preparo']], em_preparo: [['aguardando_pagamento', 'Pronto']] };
const MOTIVOS = [['sem_ingrediente', 'Sem ingrediente'], ['erro_no_pedido', 'Erro no pedido'], ['cliente_desistiu', 'Cliente desistiu'], ['suspeito', 'Suspeito'], ['outro', 'Outro']];
let conhecidos = null, somLigado = false, audio = null;

if (!sessao) location.replace('/paginas/entrar.html');

const reais = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;
function el(tag, props = {}, ...filhos) { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; }
function faixa(texto) { $('faixa-rede').textContent = texto; $('faixa-rede').hidden = !texto; }

async function api(metodo, caminho, corpo) {
    const resposta = await fetch(API_PRODUCAO + caminho, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...CABECALHOS_API, Authorization: `Bearer ${sessao.token}` },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let dados = {};
    try { dados = await resposta.json(); } catch (e) { /* sem corpo */ }
    return { ok: resposta.ok, status: resposta.status, dados };
}

// ---------- som (o navegador só libera depois de um toque) ----------
function apitar() {
    if (!somLigado || !audio) return;
    [0, 0.25].forEach((atraso) => {
        const osc = audio.createOscillator(), ganho = audio.createGain();
        osc.frequency.value = 988; ganho.gain.value = 0.25;
        osc.connect(ganho); ganho.connect(audio.destination);
        osc.start(audio.currentTime + atraso); osc.stop(audio.currentTime + atraso + 0.18);
    });
}
function ligarSom() {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    somLigado = true;
    $('faixa-som').hidden = true;
    $('btn-som').textContent = 'Som ligado';
    apitar();
}
$('btn-som').addEventListener('click', ligarSom);
$('faixa-som').addEventListener('click', ligarSom);

// ---------- quadro ----------
function cartao(p) {
    const minutos = Math.max(0, Math.round((Date.now() - new Date(p.criadoEm)) / 60000));
    const c = el('article', { className: 'cartao' },
        el('h3', { textContent: `#${p.numero} · ${p.tipo === 'mesa' ? `Mesa ${p.mesa}` : 'Entrega'}` }),
        el('small', { className: minutos >= 15 ? 'atrasado' : '', textContent: `há ${minutos} min` }),
        el('ul', {}, ...p.itens.map(i => el('li', { textContent: `${i.quantidade}× ${i.nome}` }))));
    if (p.observacao) c.append(el('p', { textContent: `Obs.: ${p.observacao}` }));
    const botoes = el('div', { className: 'botoes' });
    for (const [novo, rotulo] of ACOES[p.status] || []) {
        botoes.append(el('button', { className: 'btn btn-primario', type: 'button', textContent: rotulo, onclick: (e) => mudar(p.numero, novo, e.currentTarget) }));
    }
    botoes.append(el('button', { className: 'btn btn-contorno', type: 'button', textContent: 'Cancelar', onclick: (e) => mudar(p.numero, 'cancelado', e.currentTarget) }));
    c.append(botoes);
    return c;
}

function mostrarLista(lista) {
    for (const status of Object.keys(ACOES)) {
        const doStatus = lista.filter(p => p.status === status);
        $(`col-${status}`).replaceChildren(...doStatus.map(cartao));
        $(`n-${status}`).textContent = String(doStatus.length);
    }
}

async function carregar() {
    let r = null;
    try { r = await api('GET', '/api/painel/pedidos'); } catch (e) { /* sem rede */ }
    if (!r) {
        $('conexao').textContent = 'Sem conexão';
        faixa('Sem conexão com o servidor. Mostrando a última lista salva; tentando de novo…');
        return;
    }
    if (r.status === 401 || r.status === 403) {
        sessionStorage.removeItem(CHAVE_SESSAO); localStorage.removeItem(CHAVE_SESSAO);
        location.replace('/paginas/entrar.html');
        return;
    }
    if (!r.ok) { faixa(r.dados.message || 'Não foi possível atualizar a lista.'); return; }

    faixa('');
    $('conexao').textContent = 'Ao vivo';
    const ids = r.dados.map(p => p.numero);
    if (conhecidos && ids.some(id => !conhecidos.includes(id))) apitar(); // chegou pedido novo
    conhecidos = ids;
    try { localStorage.setItem(CHAVE_CACHE, JSON.stringify({ em: Date.now(), pedidos: r.dados })); } catch (e) { /* sem armazenamento */ }
    mostrarLista(r.dados);
}

function pedirMotivo() {
    const dialogo = $('dlg-cancelar');
    $('motivo').replaceChildren(...MOTIVOS.map(([v, t]) => el('option', { value: v, textContent: t })));
    return new Promise((resolver) => {
        dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'sim' ? $('motivo').value : null), { once: true });
        try { dialogo.showModal(); } catch (e) { dialogo.setAttribute('open', ''); }
    });
}

async function mudar(id, status, botao) {
    let motivo;
    if (status === 'cancelado') { motivo = await pedirMotivo(); if (!motivo) return; }
    botao.disabled = true;
    let r = null;
    try { r = await api('PATCH', `/api/painel/pedidos/${id}/status`, { status, motivo }); } catch (e) { /* sem rede */ }
    if (!r) faixa('Sem conexão: a mudança NÃO foi feita. Tente de novo quando a rede voltar.');
    else if (!r.ok) faixa(r.dados.message || 'Não foi possível mudar o pedido.');
    await carregar();
}

// ---------- ao abrir: mostra a última lista salva na hora e depois atualiza ----------
try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_CACHE) || 'null');
    if (salvo && Array.isArray(salvo.pedidos)) {
        conhecidos = salvo.pedidos.map(p => p.numero);
        mostrarLista(salvo.pedidos);
    }
} catch (e) { /* lista salva ilegível: ignora */ }

if (sessao) {
    carregar();
    setInterval(carregar, 4000);
    window.addEventListener('online', carregar);
}