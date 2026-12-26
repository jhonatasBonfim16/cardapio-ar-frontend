// ar3d.js — controle do 3D e do AR dos cards
//
// Responsabilidade: decidir qual card tem o modelo 3D ligado, pré-carregar os modelos,
// montar o <model-viewer> e cuidar da troca de pratos dentro do AR.
// Não sabe nada de pedido, carrinho ou preço.

const CACHE_MIDIA_AR3D = 'cardapio-midia-v1';

// ================== ESTADO ==================
let ativo = null;          // card com o 3D ligado agora
let viewerEmAR = null;     // enquanto != null, ninguém liga/desliga
let listaAR = [];          // pratos que têm modelo 3D, usada pelas setas do AR
const preaquecidos = new Set();
const naFaixa = new Set(); // cards dentro da faixa central da tela neste momento

// iPhone, iPod e iPad (o iPadOS se apresenta como Mac, por isso o teste de toque)
const EH_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ================== MARCAÇÃO DO VIEWER ==================
const MARCACAO_VIEWER = `
          <model-viewer
            ar
            ar-modes="webxr scene-viewer quick-look"
            ar-placement="floor"
            camera-controls
            ar-scale="fixed"
            touch-action="pan-y"
            shadow-intensity="1"
            exposure="1.2"
            loading="lazy">
            <button slot="ar-button" class="btn-ar">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" d="M7.5 3.75H6A2.25 2.25 0 003.75 6v1.5M16.5 3.75H18A2.25 2.25 0 0120.25 6v1.5m0 9V18a2.25 2.25 0 01-2.25 2.25h-1.5m-9 0H6A2.25 2.25 0 013.75 18v-1.5M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Ver em 3D
            </button>


            <div class="ar-ui">
              <div class="ar-titulo"><span class="ar-nome"></span></div>
              <button class="ar-seta ar-esq" aria-label="Prato anterior">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <button class="ar-seta ar-dir" aria-label="Próximo prato">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
              </button>
            </div>
          </model-viewer>`;

function criarViewerAR(nome) {
    const molde = document.createElement('div');
    molde.innerHTML = MARCACAO_VIEWER;
    const mv = molde.firstElementChild;
    mv.setAttribute('alt', `Modelo 3D de ${nome}`);
    mv.querySelector('.ar-nome').textContent = nome;
    return mv;
}

// ================== URLS DOS MODELOS ==================
function urlsDoPrato(prato) {
    const glb = prato.modelo_3d_url || prato.modelo3d || '';
    const usdz = EH_IOS && prato.modelo3d_ios
        ? `${prato.modelo3d_ios}#allowsContentScaling=0`
        : '';
    return { glb, usdz };
}

function limparHash(url) {
    if (!url) return '';
    return url.split('#')[0];
}

// ================== ATIVAR / DESATIVAR 3D ==================
function ativar(card) {
    if (viewerEmAR || ativo === card) return;
    if (ativo) desativar(ativo);
    const mv = card.querySelector('model-viewer');
    if (card.dataset.usdz) mv.setAttribute('ios-src', card.dataset.usdz);
    mv.setAttribute('src', card.dataset.glb);
    card.classList.add('ativo');
    ativo = card;
}

function desativar(card) {
    const mv = card.querySelector('model-viewer');
    mv.removeAttribute('src');
    mv.removeAttribute('ios-src');
    card.classList.remove('ativo');
    if (ativo === card) ativo = null;
}

// ================== TROCA DE PRATO (compartilhada) ==================
function mostrarPrato(mv, indice, { aplicarSrc = true } = {}) {
    const p = listaAR[indice];
    if (!p) return;

    mv.dataset.indiceAr = indice;

    const nomeEl = mv.closest('.card')?.querySelector('.ar-nome');
    if (nomeEl) nomeEl.textContent = p.nome;

    if (!aplicarSrc) return;

    if (p.usdz) mv.setAttribute('ios-src', p.usdz);
    else mv.removeAttribute('ios-src');
    mv.setAttribute('src', p.glb);
}

// ================== PRÉ-CARREGAMENTO PERSISTENTE ==================
async function preaquecerUrl(url) {
    const limpa = limparHash(url);
    if (!limpa || preaquecidos.has(limpa)) return;
    preaquecidos.add(limpa);

    try {
        if ('caches' in window) {
            const cache = await caches.open(CACHE_MIDIA_AR3D);
            const jaTem = await cache.match(limpa, { ignoreVary: true });
            if (jaTem) return;

            const resp = await fetch(limpa, { mode: 'cors', credentials: 'omit' });
            if (resp.ok) {
                await cache.put(limpa, resp);
            }
        } else {
            await fetch(limpa, { mode: 'cors', credentials: 'omit' });
        }
    } catch {
        preaquecidos.delete(limpa);
    }
}

function preaquecer(pratoOuUrl) {
    if (!pratoOuUrl) return;
    if (typeof pratoOuUrl === 'string') {
        preaquecerUrl(pratoOuUrl);
        return;
    }
    preaquecerUrl(pratoOuUrl.glb);
    if (pratoOuUrl.usdz) preaquecerUrl(pratoOuUrl.usdz);
}

function preaquecerPrimeiros() {
    if (listaAR.length > 0) preaquecer(listaAR[0]);
    if (listaAR.length > 1) preaquecer(listaAR[1]);
}

// ================== OBSERVADORES ==================
function escolherAtivo() {
    if (viewerEmAR) return;

    const centro = window.innerHeight / 2;
    let melhor = null;
    let menorDistancia = Infinity;

    naFaixa.forEach(card => {
        const r = card.getBoundingClientRect();
        const distancia = Math.abs((r.top + r.bottom) / 2 - centro);
        if (distancia < menorDistancia) {
            menorDistancia = distancia;
            melhor = card;
        }
    });

    if (melhor) ativar(melhor);
    else if (ativo) desativar(ativo);
}

const observadorAtivo = new IntersectionObserver((entradas) => {
    entradas.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) naFaixa.add(target);
        else naFaixa.delete(target);
    });
    escolherAtivo();
}, { rootMargin: '-25% 0px -25% 0px', threshold: 0 });

let rafPendente = false;
window.addEventListener('scroll', () => {
    if (rafPendente) return;
    rafPendente = true;
    requestAnimationFrame(() => {
        rafPendente = false;
        escolherAtivo();
    });
}, { passive: true });

const observadorPreload = new IntersectionObserver((entradas) => {
    entradas.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        preaquecerUrl(target.dataset.glb);
        if (target.dataset.usdz) preaquecerUrl(target.dataset.usdz);
    });
}, { rootMargin: '600px 0px', threshold: 0 });

// ================== EVENTO ar-status ==================
document.addEventListener('ar-status', (e) => {
    const mv = e.target;
    if (!mv || mv.tagName !== 'MODEL-VIEWER') return;
    const status = e.detail.status;

    if (status === 'session-started') {
        viewerEmAR = mv;
    } else if (status === 'not-presenting' || status === 'failed') {
        if (viewerEmAR === mv) viewerEmAR = null;

        const i = Number(mv.dataset.indiceOriginal);
        if (listaAR[i] && mv.dataset.indiceAr !== String(i)) {
            const card = mv.closest('.card');
            mostrarPrato(mv, i, { aplicarSrc: card === ativo });
        }

        escolherAtivo();
    }
}, true);

// ================== API USADA PELO main.js ==================
function iniciarListaAR(pratos) {
    listaAR = pratos
        .map(p => ({ nome: p.nome || 'Prato sem nome', ...urlsDoPrato(p) }))
        .filter(p => p.glb);
}

function reiniciarAR3D() {
    if (ativo) desativar(ativo);
    observadorAtivo.disconnect();
    observadorPreload.disconnect();
    naFaixa.clear();
    ativo = null;
}

function registrarCardAR(card, prato) {
    const { glb, usdz } = urlsDoPrato(prato);
    card.dataset.glb = glb;
    card.dataset.usdz = usdz;

    const mv = card.querySelector('model-viewer');

    const indice = listaAR.findIndex(p => p.glb === glb);
    mv.dataset.indiceAr = indice;
    mv.dataset.indiceOriginal = indice;

    if (!glb) {
        mv.removeAttribute('ar');
        card.querySelector('.btn-ar').hidden = true;
        card.querySelector('.ar-ui').hidden = true;
        return;
    }

    const trocarAR = (delta) => {
        const n = listaAR.length;
        if (n < 2) return;

        const atual = Number(mv.dataset.indiceAr);
        const novo = ((atual < 0 ? 0 : atual) + delta + n) % n;

        mostrarPrato(mv, novo);

        preaquecer(listaAR[(novo + 1) % n]);
        preaquecer(listaAR[(novo - 1 + n) % n]);
    };

    card.querySelectorAll('.ar-seta').forEach(btn => {
        btn.addEventListener('beforexrselect', e => e.preventDefault());
    });
    card.querySelector('.ar-esq').addEventListener('click', () => trocarAR(-1));
    card.querySelector('.ar-dir').addEventListener('click', () => trocarAR(1));

    observadorAtivo.observe(card);
    observadorPreload.observe(card);
}