// painel.js — tela da equipe (garçom, cozinha, caixa, admin e dono). Depende de config.js.
// Toda regra de verdade está na API; aqui só se mostram os botões da função de cada pessoa.
const $ = (id) => document.getElementById(id);
const CHAVE = 'painel_sessao';
let sessao = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
let conhecidos = null, chamadosConhecidos = null, ciclosChamadoPendente = 0;
let somLigado = false, audio = null, timer = null;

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
    localStorage.removeItem(CHAVE);
    sessao = null; conhecidos = null; chamadosConhecidos = null; ciclosChamadoPendente = 0;
    clearInterval(timer);
    $('tela-login').hidden = false; $('tela-painel').hidden = true; $('acoes-topo').hidden = true;
    $('funcao').textContent = 'Equipe';
}
$('btn-sair').addEventListener('click', sair);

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
    // Acorde agradável (Dó5 -> Mi5 -> Sol5 -> Dó6) estilo sino de recepção/balcão para PEDIDOS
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

function apitarChamado() {
    if (navigator.vibrate) navigator.vibrate([180, 90, 240]);
    if (!somLigado || !audio) return;
    if (audio.state === 'suspended') audio.resume();

    const agora = audio.currentTime;
    // Bipe duplo agudo (Lá5 -> Dó#6) estilo campainha para CHAMADO DE GARÇOM
    const notas = [
        { freq: 880.00, inicio: 0.00, duracao: 0.28 },
        { freq: 1108.73, inicio: 0.22, duracao: 0.45 }
    ];

    notas.forEach(({ freq, inicio, duracao }) => {
        const osc = audio.createOscillator();
        const ganho = audio.createGain();

        osc.type = 'triangle'; // Timbre mais brilhante que diferencia do som de pedido
        osc.frequency.setValueAtTime(freq, agora + inicio);

        ganho.gain.setValueAtTime(0.001, agora + inicio);
        ganho.gain.linearRampToValueAtTime(0.22, agora + inicio + 0.02);
        ganho.gain.exponentialRampToValueAtTime(0.0001, agora + inicio + duracao);

        osc.connect(ganho);
        ganho.connect(audio.destination);

        osc.start(agora + inicio);
        osc.stop(agora + inicio + duracao);
    });
}

// ---------- fila ----------
function abrirPainel() {
    if (sessao.papel === 'cozinha') {
        localStorage.setItem(CHAVE, JSON.stringify(sessao));
        location.replace('/paginas/cozinha.html');
        return;
    }

    $('tela-login').hidden = true; $('tela-painel').hidden = false; $('acoes-topo').hidden = false;
    $('funcao').textContent = FUNCAO[sessao.papel] || 'Equipe';
    $('anotar').hidden = !['garcom', 'admin', 'dono'].includes(sessao.papel);
    $('chamados').hidden = $('anotar').hidden;
    $('contas').hidden = !['caixa', 'admin', 'dono'].includes(sessao.papel);
    if (!$('anotar').hidden) carregarPratos();
    carregar();
    clearInterval(timer);
    timer = setInterval(carregar, 5000);
}

async function carregar() {
    carregarChamados();
    carregarContas();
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

// ---------- caixa: contas das mesas ----------
async function carregarContas() {
    if ($('contas').hidden) return;
    const r = await api('GET', '/api/painel/contas');
    if (!r.ok) return;
    $('lista-contas').replaceChildren(...r.dados.map(cartaoConta));
    if (r.dados.length === 0) $('lista-contas').append(el('p', { className: 'sub', textContent: 'Nenhuma conta aberta.' }));
}

// Botão em dois toques: o primeiro pede confirmação, o segundo executa
function botaoConta(id, motivo, rotulo, classe, desligado = false) {
    const b = el('button', { className: classe, type: 'button', textContent: rotulo, disabled: desligado });
    let armado = false;
    b.onclick = async () => {
        if (!armado) { armado = true; b.textContent = 'Confirmar?'; setTimeout(() => { armado = false; b.textContent = rotulo; }, 3000); return; }
        const r = await api('POST', `/api/painel/contas/${id}/encerrar`, { motivo });
        $('aviso').textContent = r.ok ? '' : (r.dados.message || 'Não foi possível encerrar a conta.');
        carregarContas();
        carregar();
    };
    return b;
}

function cartaoConta(c) {
    const minutos = Math.max(0, Math.round((Date.now() - new Date(c.abertaEm)) / 60000));
    const situacao = { pago: 'pago', aguardando_pagamento: 'pronto' };
    const caixa = el('article', { className: 'cartao' },
        el('h3', { textContent: `Mesa ${c.mesa}` }), el('small', { textContent: `aberta há ${minutos} min` }),
        el('ul', {}, ...c.pedidos.map(p => el('li', { textContent: `#${p.numero} · ${reais(p.total)} · ${situacao[p.status] || 'em preparo'}` }))),
        el('strong', { textContent: `Total: ${reais(c.total)}` }));
    if (c.emPreparo > 0) caixa.append(el('p', { className: 'erro', textContent: `${c.emPreparo} pedido(s) ainda em preparo` }));
    caixa.append(el('div', { className: 'botoes' },
        botaoConta(c.id, 'paga', 'Receber tudo', 'btn btn-primario', c.emPreparo > 0),
        botaoConta(c.id, 'nao_pagou', 'Não pagou', 'btn btn-contorno'),
        botaoConta(c.id, 'cortesia', 'Cortesia', 'btn btn-contorno')));
    return caixa;
}

// ---------- garçom: fila de chamados das mesas ----------
// Quem assume um chamado o trava para os outros garçons (a API garante).
async function carregarChamados() {
    if ($('chamados').hidden) return;
    const r = await api('GET', '/api/painel/chamados');
    if (!r.ok) return;

    const ids = r.dados.map(c => c.id);
    const chegouNovo = chamadosConhecidos && ids.some(id => !chamadosConhecidos.includes(id));
    const temPendente = r.dados.some(c => c.status === 'aberto');

    if (chegouNovo) {
        apitarChamado();
        ciclosChamadoPendente = 0;
    } else if (temPendente) {
        ciclosChamadoPendente += 1;
        // Repete o alerta a cada 15s (3 ciclos de 5s) enquanto houver chamado sem ninguém assumir
        if (ciclosChamadoPendente >= 3) {
            apitarChamado();
            ciclosChamadoPendente = 0;
        }
    } else {
        ciclosChamadoPendente = 0;
    }

    chamadosConhecidos = ids;
    $('lista-chamados').replaceChildren(...r.dados.map(cartaoChamado));
    if (r.dados.length === 0) $('lista-chamados').append(el('p', { className: 'sub', textContent: 'Nenhum chamado.' }));
}

function botaoChamado(id, acao, rotulo, classe) {
    return el('button', {
        className: classe, type: 'button', textContent: rotulo, onclick: async () => {
            const r = await api('PATCH', `/api/painel/chamados/${id}`, { acao });
            $('aviso').textContent = r.ok ? '' : (r.dados.message || 'Não foi possível.');
            carregarChamados();
        }
    });
}

function cartaoChamado(c) {
    const minutos = Math.max(0, Math.round((Date.now() - new Date(c.criadoEm)) / 60000));
    const caixa = el('article', { className: 'cartao' }, el('h3', { textContent: `Mesa ${c.mesa}` }), el('small', { textContent: `chamando há ${minutos} min` }));
    const botoes = el('div', { className: 'botoes' });
    if (c.status === 'aberto') {
        botoes.append(botaoChamado(c.id, 'assumir', 'Assumir', 'btn btn-primario'), botaoChamado(c.id, 'descartar', 'Descartar', 'btn btn-contorno'));
    } else if (c.meu || ['admin', 'dono'].includes(sessao.papel)) {
        caixa.append(el('p', { textContent: c.meu ? 'Você está atendendo' : `Atendendo: ${c.assumidoPorNome}` }));
        botoes.append(botaoChamado(c.id, 'concluir', 'Concluir', 'btn btn-primario'), botaoChamado(c.id, 'descartar', 'Descartar', 'btn btn-contorno'));
    } else {
        caixa.append(el('p', { textContent: `Atendendo: ${c.assumidoPorNome}` }));
    }
    caixa.append(botoes);
    return caixa;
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


// Olhos do password
const inputSenha = document.getElementById('senha');
const btnOlho = document.getElementById('btn-olho');
const iconeOlho = document.getElementById('icone-olho');

if (inputSenha && btnOlho && iconeOlho) {
    const svgOlhoAberto = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
    `;

    const svgOlhoFechado = `
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
    `;

    btnOlho.addEventListener('click', () => {
        const estaOculta = inputSenha.type === 'password';
        inputSenha.type = estaOculta ? 'text' : 'password';
        iconeOlho.innerHTML = estaOculta ? svgOlhoFechado : svgOlhoAberto;
    });
}