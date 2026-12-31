// cozinha.js — painel da cozinha: pedidos em colunas, aviso sonoro e lista guardada para quando a rede cair.
// Depende de config.js. Sessão via cookie HttpOnly (credentials: 'include'). A regra de verdade está na API.
const $ = (id) => document.getElementById(id);
const CHAVE_SESSAO = 'painel_sessao';
const CHAVE_CACHE = `cozinha_cache_${RESTAURANTE}`;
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

let conhecidos = null;
let somLigado = false;
let audio = null;
let timerFila = null;
let iniciado = false;

function limparStorageLegado() {
    for (const chave of [CHAVE_SESSAO, 'token', 'auth_token']) {
        try { sessionStorage.removeItem(chave); } catch {}
        try { localStorage.removeItem(chave); } catch {}
    }
}

function cabecalhosApi(incluirSlug = false) {
    const base = typeof CABECALHOS_API === 'object' && CABECALHOS_API ? CABECALHOS_API : {};
    const slug = String(window.RESTAURANTE_SLUG ?? (typeof RESTAURANTE !== 'undefined' ? RESTAURANTE : '') ?? base['X-Restaurante'] ?? '').trim();
    return {
        ...base,
        ...(incluirSlug && slug ? { 'X-Restaurante': slug } : {}),
    };
}

function el(tag, props = {}, ...filhos) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...filhos);
    return e;
}

function faixa(texto) {
    $('faixa-rede').textContent = texto;
    $('faixa-rede').hidden = !texto;
}

async function api(metodo, caminho, corpo, { incluirSlug = false } = {}) {
    const resposta = await fetch(API_PRODUCAO + caminho, {
        method: metodo,
        credentials: 'include',
        cache: 'no-store',
        headers: {
            ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...cabecalhosApi(incluirSlug),
        },
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    let dados = {};
    try {
        dados = await resposta.json();
    } catch {}
    return { ok: resposta.ok, status: resposta.status, dados };
}

async function encerrarSessaoRedirecionando(status) {
    clearInterval(timerFila);
    try { localStorage.removeItem(CHAVE_CACHE); } catch {}
    limparStorageLegado();
    if (status === 403) {
        try { await api('POST', '/api/usuario/logout', undefined, { incluirSlug: true }); } catch {}
        location.replace('/paginas/entrar');
        return;
    }
    const voltar = encodeURIComponent(location.pathname + location.search);
    location.replace(`/paginas/entrar?voltar=${voltar}`);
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

const SOM_CONFIG = {
    volume: 0.30,
    cooldownMs: 900,
    corteFiltroHz: 3600,
    notas: [
        { freq: 880.0, atraso: 0.0,  duracao: 0.14, brilho: 0.30 }, // A5
        { freq: 1319,  atraso: 0.13, duracao: 0.28, brilho: 0.25 }, // E6
        { freq: 880.0, atraso: 0.30, duracao: 0.18, brilho: 0.20 }, // A5
    ],
};

const SOM_COZINHA_META = {
    cooldownMs: SOM_CONFIG.cooldownMs,
    ataqueSeg: 0.008,
};

let ultimoApitoEm = 0;

function agendarNotas(ctx, agora) {
    const pico = Math.max(0.001, Math.min(0.8, SOM_CONFIG.volume));

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.setValueAtTime(SOM_CONFIG.corteFiltroHz, agora);
    filtro.Q.setValueAtTime(0.7, agora);

    const mestre = ctx.createGain();
    mestre.gain.setValueAtTime(1, agora);

    filtro.connect(mestre);
    mestre.connect(ctx.destination);

    for (const nota of SOM_CONFIG.notas) {
        const inicio = agora + Math.max(0, Number(nota.atraso) || 0);
        const duracao = Math.max(0.08, Number(nota.duracao) || 0.3);
        const fim = inicio + duracao;
        const ataqueFim = Math.min(inicio + SOM_COZINHA_META.ataqueSeg, inicio + duracao * 0.2);

        const corpo = ctx.createOscillator();
        const ganhoCorpo = ctx.createGain();
        corpo.type = 'sine';
        corpo.frequency.setValueAtTime(nota.freq, inicio);
        corpo.frequency.exponentialRampToValueAtTime(nota.freq * 0.996, fim);

        ganhoCorpo.gain.setValueAtTime(0.0001, inicio);
        ganhoCorpo.gain.exponentialRampToValueAtTime(pico, ataqueFim);
        ganhoCorpo.gain.exponentialRampToValueAtTime(0.0001, fim);

        corpo.connect(ganhoCorpo);
        ganhoCorpo.connect(filtro);

        const brilho = ctx.createOscillator();
        const ganhoBrilho = ctx.createGain();
        const fimBrilho = inicio + Math.min(duracao * 0.45, 0.16);
        const nivelBrilho = Math.max(0.0001, pico * (nota.brilho ?? 0.25));

        brilho.type = 'triangle';
        brilho.frequency.setValueAtTime(nota.freq * 2, inicio);

        ganhoBrilho.gain.setValueAtTime(0.0001, inicio);
        ganhoBrilho.gain.exponentialRampToValueAtTime(nivelBrilho, ataqueFim);
        ganhoBrilho.gain.exponentialRampToValueAtTime(0.0001, fimBrilho);

        brilho.connect(ganhoBrilho);
        ganhoBrilho.connect(filtro);

        corpo.start(inicio);
        corpo.stop(fim + 0.04);

        brilho.start(inicio);
        brilho.stop(fimBrilho + 0.03);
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
        } catch {}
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
    } catch {}

    if (!r) {
        $('conexao').textContent = 'Sem conexão';
        faixa('Sem conexão com o servidor. Mostrando a última lista salva; tentando de novo…');
        return;
    }
    if (r.status === 401 || r.status === 403) {
        await encerrarSessaoRedirecionando(r.status);
        return;
    }
    if (!r.ok) {
        faixa(r.dados.message || 'Não foi possível atualizar a lista.');
        return;
    }

    faixa('');
    $('conexao').textContent = 'Ao vivo';
    const ids = r.dados.map((p) => p.numero);
    if (conhecidos && ids.some((id) => !conhecidos.includes(id))) apitar();
    conhecidos = ids;
    try {
        localStorage.setItem(CHAVE_CACHE, JSON.stringify({ em: Date.now(), pedidos: r.dados }));
    } catch {}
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
        } catch {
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
    } catch {}
    if (!r) faixa('Sem conexão: a mudança NÃO foi feita. Tente de novo quando a rede voltar.');
    else if (r.status === 401 || r.status === 403) {
        await encerrarSessaoRedirecionando(r.status);
        return;
    } else if (!r.ok) faixa(r.dados.message || 'Não foi possível mudar o pedido.');
    await carregar();
}

// ---------- ao abrir: mostra a última lista salva na hora e depois atualiza ----------
try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_CACHE) || 'null');
    if (salvo && Array.isArray(salvo.pedidos)) {
        conhecidos = salvo.pedidos.map((p) => p.numero);
        mostrarLista(salvo.pedidos);
    }
} catch {}

async function iniciarCozinha() {
    if (iniciado) return;
    iniciado = true;
    limparStorageLegado();

    if (window.sessaoPronta) {
        const usuario = await window.sessaoPronta;
        if (!usuario) return;
    } else {
        const eu = await api('GET', '/api/eu');
        if (eu.status === 401 || eu.status === 403) {
            await encerrarSessaoRedirecionando(eu.status);
            return;
        }
        const papel = eu.dados?.usuario?.papel ?? eu.dados?.papel;
        if (!eu.ok || !['cozinha', 'admin', 'dono'].includes(papel)) {
            await encerrarSessaoRedirecionando(403);
            return;
        }
    }

    await carregar();
    clearInterval(timerFila);
    timerFila = setInterval(carregar, 4000);
    window.addEventListener('online', carregar);
}

window.addEventListener('guarda:ok', iniciarCozinha, { once: true });
iniciarCozinha();