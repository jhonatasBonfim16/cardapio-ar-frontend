// cozinha.js — painel da cozinha: pedidos em colunas, aviso sonoro e lista guardada para quando a rede cair.
// Depende de config.js. Só entra quem tem login de cozinha (ou admin/dono). A regra de verdade está na API.
const $ = (id) => document.getElementById(id);
const CHAVE_SESSAO = 'painel_sessao';
const CHAVE_CACHE = `cozinha_cache_${RESTAURANTE}`;
const sessao = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO) || 'null');
const ACOES = {
    enviado: [['recebido', 'Receber']],
    recebido: [['em_preparo', 'Iniciar preparo']],
    em_preparo: [['aguardando_pagamento', 'Pronto']],
};
const MOTIVOS = [
    ['sem_ingrediente', 'Sem ingrediente'],
    ['erro_no_pedido', 'Erro no pedido'],
    ['cliente_desistiu', 'Cliente desistiu'],
    ['suspeito', 'Suspeito'],
    ['outro', 'Outro'],
];

// Ajuste fino do som (frequências em Hz, volume pico e espaçamento)
const SOM_CONFIG = {
    notas: [
        { freq: 880, atraso: 0, duracao: 0.14 },
        { freq: 1174.66, atraso: 0.18, duracao: 0.22 },
    ],
    volume: 0.18,
};

let conhecidos = null;
let somLigado = false;
let audio = null;

if (!sessao) location.replace('/paginas/entrar.html');

function el(tag, props = {}, ...filhos) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...filhos);
    return e;
}

function faixa(texto) {
    $('faixa-rede').textContent = texto;
    $('faixa-rede').hidden = !texto;
}

async function api(metodo, caminho, corpo) {
    const resposta = await fetch(API_PRODUCAO + caminho, {
        method: metodo,
        headers: {
            'Content-Type': 'application/json',
            ...CABECALHOS_API,
            Authorization: `Bearer ${sessao.token}`,
        },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let dados = {};
    try {
        dados = await resposta.json();
    } catch (e) { /* sem corpo */ }
    return { ok: resposta.ok, status: resposta.status, dados };
}

// ---------- som (o navegador só libera depois de um toque) ----------
function atualizarVisualBotaoSom() {
    const btn = $('btn-som');
    if (!btn) return;

    if (somLigado) {
        btn.textContent = '🔔 Som ligado';
        btn.style.setProperty('background', '#2e7d32', 'important');
        btn.style.setProperty('border-color', '#2e7d32', 'important');
        btn.style.setProperty('color', '#ffffff', 'important');
        btn.style.setProperty('animation', 'pulsar-alerta 1.8s infinite', 'important');
        btn.style.setProperty('box-shadow', 'none', 'important');
    } else {
        btn.textContent = '🔇 Ativar som';
        btn.style.setProperty('background', '#ff5722', 'important');
        btn.style.setProperty('border-color', '#ff5722', 'important');
        btn.style.setProperty('color', '#ffffff', 'important');
        btn.style.setProperty('animation', 'pulsar-alerta 1.8s infinite', 'important');
    }

    btn.setAttribute('aria-pressed', String(somLigado));
}
const SOM_COZINHA_META = {
    cooldownMs: 900, // evita chuva de apitos se chegarem vários pedidos colados
    ataqueMaxSeg: 0.02
};

let ultimoApitoEm = 0;

function agendarNotas(ctx, agora) {
    const picoGanho = Math.max(0.001, Math.min(1, SOM_CONFIG.volume));

    for (const { freq, atraso, duracao } of SOM_CONFIG.notas) {
        const duracaoSegura = Math.max(0.05, Number(duracao) || 0.15);
        const inicio = agora + Math.max(0, Number(atraso) || 0);
        const fim = inicio + duracaoSegura;
        const picoEm = Math.min(inicio + SOM_COZINHA_META.ataqueMaxSeg, inicio + duracaoSegura * 0.4);

        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, inicio);

        ganho.gain.setValueAtTime(0.0001, inicio);
        ganho.gain.exponentialRampToValueAtTime(picoGanho, picoEm);
        ganho.gain.exponentialRampToValueAtTime(0.0001, fim);

        osc.connect(ganho);
        ganho.connect(ctx.destination);

        osc.start(inicio);
        osc.stop(fim + 0.03);
    }
}

function apitar({ forcar = false } = {}) {
    if (!somLigado || !audio) return;

    const agoraMs = Date.now();
    if (!forcar && agoraMs - ultimoApitoEm < SOM_COZINHA_META.cooldownMs) return;
    ultimoApitoEm = agoraMs;

    if (audio.state === 'suspended') {
        audio.resume()
            .then(() => agendarNotas(audio, audio.currentTime + 0.02))
            .catch(() => {});
        return;
    }

    agendarNotas(audio, audio.currentTime + 0.02);
}

async function ligarSom() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();

    somLigado = true;
    $('faixa-som').hidden = true;
    atualizarVisualBotaoSom();

    if (audio && audio.state === 'suspended') {
        try {
            await audio.resume();
        } catch {
            // mantém o estado ligado; próxima chamada tenta retomar
        }
    }

    apitar({ forcar: true });
}

function alternarSom() {
    if (!somLigado) {
        ligarSom();
        return;
    }
    somLigado = false;
    $('faixa-som').hidden = false;
    atualizarVisualBotaoSom();
}

$('btn-som').addEventListener('click', alternarSom);
$('faixa-som').addEventListener('click', ligarSom);
atualizarVisualBotaoSom();
// ---------- quadro ----------
function cartao(p) {
    const minutos = Math.max(0, Math.round((Date.now() - new Date(p.criadoEm)) / 60000));
    const c = el('article', { className: 'cartao' },
        el('h3', { textContent: `#${p.numero} · ${p.tipo === 'mesa' ? `Mesa ${p.mesa}` : 'Entrega'}` }),
        el('small', { className: minutos >= 15 ? 'atrasado' : '', textContent: `há ${minutos} min` }),
        el('ul', {}, ...p.itens.map((i) => el('li', { textContent: `${i.quantidade}× ${i.nome}` }))),
    );
    if (p.observacao) c.append(el('p', { textContent: `Obs.: ${p.observacao}` }));

    const botoes = el('div', { className: 'botoes' });
    for (const [novo, rotulo] of ACOES[p.status] || []) {
        botoes.append(el('button', {
            className: 'btn btn-primario',
            type: 'button',
            textContent: rotulo,
            onclick: (e) => mudar(p.numero, novo, e.currentTarget),
        }));
    }
    botoes.append(el('button', {
        className: 'btn btn-contorno',
        type: 'button',
        textContent: 'Cancelar',
        onclick: (e) => mudar(p.numero, 'cancelado', e.currentTarget),
    }));
    c.append(botoes);
    return c;
}

function mostrarLista(lista) {
    for (const status of Object.keys(ACOES)) {
        const doStatus = lista.filter((p) => p.status === status);
        $(`col-${status}`).replaceChildren(...doStatus.map(cartao));
        $(`n-${status}`).textContent = String(doStatus.length);
    }
}

async function carregar() {
    let r = null;
    try {
        r = await api('GET', '/api/painel/pedidos');
    } catch (e) { /* sem rede */ }

    if (!r) {
        $('conexao').textContent = 'Sem conexão';
        faixa('Sem conexão com o servidor. Mostrando a última lista salva; tentando de novo…');
        return;
    }
    if (r.status === 401 || r.status === 403) {
        sessionStorage.removeItem(CHAVE_SESSAO);
        localStorage.removeItem(CHAVE_SESSAO);
        location.replace('/paginas/entrar.html');
        return;
    }
    if (!r.ok) {
        faixa(r.dados.message || 'Não foi possível atualizar a lista.');
        return;
    }

    faixa('');
    $('conexao').textContent = 'Ao vivo';
    const ids = r.dados.map((p) => p.numero);
    if (conhecidos && ids.some((id) => !conhecidos.includes(id))) apitar(); // chegou pedido novo
    conhecidos = ids;
    try {
        localStorage.setItem(CHAVE_CACHE, JSON.stringify({ em: Date.now(), pedidos: r.dados }));
    } catch (e) { /* sem armazenamento */ }
    mostrarLista(r.dados);
}

function pedirMotivo() {
    const dialogo = $('dlg-cancelar');
    $('motivo').replaceChildren(...MOTIVOS.map(([v, t]) => el('option', { value: v, textContent: t })));
    return new Promise((resolver) => {
        dialogo.addEventListener(
            'close',
            () => resolver(dialogo.returnValue === 'sim' ? $('motivo').value : null),
            { once: true },
        );
        try {
            dialogo.showModal();
        } catch (e) {
            dialogo.setAttribute('open', '');
        }
    });
}

async function mudar(id, status, botao) {
    let motivo;
    if (status === 'cancelado') {
        motivo = await pedirMotivo();
        if (!motivo) return;
    }
    botao.disabled = true;
    let r = null;
    try {
        r = await api('PATCH', `/api/painel/pedidos/${id}/status`, { status, motivo });
    } catch (e) { /* sem rede */ }
    if (!r) faixa('Sem conexão: a mudança NÃO foi feita. Tente de novo quando a rede voltar.');
    else if (!r.ok) faixa(r.dados.message || 'Não foi possível mudar o pedido.');
    await carregar();
}

// ---------- ao abrir: mostra a última lista salva na hora e depois atualiza ----------
try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_CACHE) || 'null');
    if (salvo && Array.isArray(salvo.pedidos)) {
        conhecidos = salvo.pedidos.map((p) => p.numero);
        mostrarLista(salvo.pedidos);
    }
} catch (e) { /* lista salva ilegível: ignora */ }

if (sessao) {
    carregar();
    setInterval(carregar, 4000);
    window.addEventListener('online', carregar);
}