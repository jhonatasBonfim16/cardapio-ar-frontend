// admin.js — mesas e QR codes, bloqueios e pedidos suspeitos. Depende de config.js, avisos.js e guarda.js.
const $ = (id) => document.getElementById(id);
const sessao = JSON.parse(sessionStorage.getItem('painel_sessao') || localStorage.getItem('painel_sessao') || 'null');
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const botao = (texto, aoClicar, classe = 'btn btn-contorno') => el('button', { className: classe, type: 'button', textContent: texto, onclick: aoClicar });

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
function deu(r) { $('aviso').textContent = r.ok ? '' : (r.dados.message || 'Não foi possível concluir.'); return r.ok; }

// O QR chega em SVG e vira uma imagem: uma imagem não executa nada
const imagemQr = (svg) => el('img', { alt: 'QR code da mesa', width: 220, height: 220, src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });

// ---------- mesas ----------
async function mostrarQr(numero) {
    const r = await api('GET', `/api/admin/mesas/${numero}/qr`);
    if (deu(r)) $('qr-visto').replaceChildren(el('h3', { textContent: `Mesa ${numero}` }), imagemQr(r.dados.svg));
}

async function carregarMesas() {
    const r = await api('GET', '/api/admin/mesas');
    if (!deu(r)) return;
    $('mesas').replaceChildren(...r.dados.map(m => el('tr', {}, el('td', { textContent: `Mesa ${m.numero}` }), el('td', {},
        botao('Ver QR', () => mostrarQr(m.numero)),
        botao('Gerar novo QR', async () => {
            if (!(await confirmar(`O QR impresso da mesa ${m.numero} deixa de funcionar na hora.`, { titulo: 'Trocar o QR', sim: 'Trocar', nao: 'Voltar' }))) return;
            if (deu(await api('POST', `/api/admin/mesas/${m.numero}/nova-chave`))) { toast('QR trocado'); mostrarQr(m.numero); }
        })))));
}

$('form-mesas').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (deu(await api('POST', '/api/admin/mesas', { quantidade: Number($('qtd').value) }))) { toast('Mesas criadas'); carregarMesas(); }
});

$('btn-imprimir').addEventListener('click', async () => {
    const lista = await api('GET', '/api/admin/mesas');
    if (!deu(lista)) return;
    const folhas = [];
    for (const m of lista.dados) {
        const qr = await api('GET', `/api/admin/mesas/${m.numero}/qr`);
        if (!deu(qr)) return;
        folhas.push(el('div', { className: 'folha-qr' }, el('h1', { textContent: `Mesa ${m.numero}` }), imagemQr(qr.dados.svg), el('p', { textContent: 'Escaneie para ver o cardápio e pedir' })));
    }
    $('impressao').replaceChildren(...folhas);
    window.print();
});

// ---------- bloqueios e suspeitos ----------
async function bloquear(tipo, valor, motivo, horas) {
    if (deu(await api('POST', '/api/admin/bloqueios', { tipo, valor, motivo, horas }))) { toast('Bloqueio criado'); carregarBloqueios(); }
}

async function carregarBloqueios() {
    const [sus, blo] = await Promise.all([api('GET', '/api/admin/suspeitos'), api('GET', '/api/admin/bloqueios')]);
    if (deu(sus)) {
        $('suspeitos').replaceChildren(...sus.dados.map(s => el('tr', {},
            el('td', { textContent: s.aparelho ? `${s.aparelho.slice(0, 8)}…` : '—' }), el('td', { textContent: s.ip || '—' }), el('td', { textContent: String(s.cancelamentos) }),
            el('td', {},
                ...(s.aparelho ? [botao('Bloquear aparelho', () => bloquear('dispositivo', s.aparelho, 'pedidos suspeitos'), 'btn btn-primario')] : []),
                ...(s.ip ? [botao('Bloquear IP', async () => {
                    if (await confirmar('Bloquear um IP bloqueia todos os que usam a mesma rede. Se for o Wi-Fi do restaurante, os clientes ficam sem pedir. Continuar?', { titulo: 'Bloquear IP', sim: 'Bloquear', nao: 'Voltar' })) bloquear('ip', s.ip, 'pedidos suspeitos');
                })] : [])))));
    }
    if (deu(blo)) {
        $('bloqueios').replaceChildren(...blo.dados.map(b => el('tr', {},
            el('td', { textContent: b.tipo }), el('td', { textContent: b.valor }), el('td', { textContent: b.motivo || '—' }),
            el('td', { textContent: b.expiraEm ? new Date(b.expiraEm).toLocaleString('pt-BR') : 'nunca' }),
            el('td', {}, botao('Remover', async () => { if (deu(await api('DELETE', `/api/admin/bloqueios/${b.id}`))) { toast('Bloqueio removido'); carregarBloqueios(); } })))));
    }
}

$('form-bloqueio').addEventListener('submit', (e) => {
    e.preventDefault();
    bloquear($('bt').value, $('bv').value, $('bm').value, $('bh').value);
    $('form-bloqueio').reset();
});

if (sessao) { // sem sessão, o guarda.js já está levando a pessoa ao login
    carregarMesas();
    carregarBloqueios();
}