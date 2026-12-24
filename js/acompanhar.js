// acompanhar.js — "Meus pedidos": status quase em tempo real (consulta a cada 5 segundos) e o cupom.
// Cria a própria tela (botão fixo + janela), então basta carregar este arquivo no cardápio,
// depois do carrinho.js. Depende de: config.js (RESTAURANTE) e pedido.js (consultarPedido).
(() => {
    const CHAVE = 'meus_pedidos';
    const FINAIS = ['pago', 'cancelado'];
    const cupons = {}; // id -> último cupom recebido da API
    let salvos = [];
    let cronometro = null;

    const novoEl = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
    const dinheiro = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;
    const meus = () => salvos.filter(p => p.restaurante === RESTAURANTE);
    const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(salvos.slice(-20))); } catch (e) { /* sem armazenamento */ } };

    try { // pedidos de mais de 12 horas saem da lista
        salvos = JSON.parse(localStorage.getItem(CHAVE) || '[]').filter(p => p.em > Date.now() - 12 * 3600 * 1000);
    } catch (e) { salvos = []; }

    document.head.append(novoEl('link', { rel: 'stylesheet', href: '/css/acompanhar.css' }));
    const botao = novoEl('button', { id: 'btn-meus-pedidos', className: 'btn-meus-pedidos', type: 'button', hidden: true, onclick: abrirJanela });
    const janela = novoEl('dialog', { id: 'dlg-pedidos', className: 'janela-pedidos' });
    document.body.append(botao, janela);

    function cartaoCupom(p) {
        return novoEl('article', { className: 'cupom' },
            novoEl('h3', { textContent: `Pedido #${p.numero}${p.mesa ? ` · Mesa ${p.mesa}` : ' · Entrega'}` }),
            novoEl('p', { className: `status status-${p.status}`, textContent: p.statusTexto }),
            novoEl('ul', {}, ...p.itens.map(i => novoEl('li', { textContent: `${i.quantidade}× ${i.nome} — ${dinheiro(i.subtotal)}` }))),
            novoEl('p', { className: 'cupom-total', textContent: `Total: ${dinheiro(p.total)}` }),
            ...(p.status === 'aguardando_pagamento' ? [novoEl('p', { textContent: 'Apresente este cupom no caixa para pagar.' })] : []),
            novoEl('small', { textContent: p.aviso }));
    }

    function desenhar() {
        const lista = meus();
        botao.hidden = lista.length === 0;
        const ativos = lista.filter(p => !FINAIS.includes(cupons[p.id]?.status)).length;
        botao.textContent = ativos ? `Meus pedidos (${ativos})` : 'Meus pedidos';
        janela.replaceChildren(
            novoEl('h2', { textContent: 'Meus pedidos' }),
            ...lista.slice().reverse().map(p => cupons[p.id] ? cartaoCupom(cupons[p.id]) : novoEl('p', { textContent: `Pedido #${p.id}: carregando…` })),
            novoEl('button', { className: 'btn-fechar-janela', type: 'button', textContent: 'Fechar', onclick: () => { try { janela.close(); } catch (e) { janela.removeAttribute('open'); } } }));
    }

    function abrirJanela() {
        desenhar();
        try { janela.showModal(); } catch (e) { janela.setAttribute('open', ''); }
    }

    async function atualizar() {
        for (const p of meus().filter(x => !FINAIS.includes(cupons[x.id]?.status))) {
            const r = await consultarPedido(p.id, p.tipo);
            if (r.ok && r.pedido) {
                if (cupons[p.id] && cupons[p.id].status !== r.pedido.status && navigator.vibrate) navigator.vibrate(200);
                cupons[p.id] = r.pedido;
            } else if (r.status === 404) { // o servidor não conhece mais este pedido
                salvos = salvos.filter(x => x !== p);
                gravar();
            }
        }
        desenhar();
        if (meus().every(p => FINAIS.includes(cupons[p.id]?.status)) && cronometro) { clearInterval(cronometro); cronometro = null; }
    }

    function iniciar() { if (!cronometro) cronometro = setInterval(atualizar, 5000); }

    // Busca na API se já existe algum pedido ativo para esta mesa (caso o cliente tenha fechado o navegador)
    async function sincronizarPedidosDaMesa() {
        // Pega o número da mesa da URL (?mesa=5) ou da variável global, ajuste conforme seu config.js
        const mesaAtual = new URLSearchParams(window.location.search).get('mesa') || window.MESA;
        if (!mesaAtual || typeof API_URL === 'undefined') return;

        try {
            const resp = await fetch(`${API_URL}/pedidos/mesa/${mesaAtual}?restaurante=${RESTAURANTE}`);
            if (!resp.ok) return;
            const dados = await resp.json();
            const listaApi = Array.isArray(dados) ? dados : (dados.pedidos || []);

            let adicionou = false;
            for (const p of listaApi) {
                if (!FINAIS.includes(p.status) && !salvos.some(s => s.id === p.id && s.restaurante === RESTAURANTE)) {
                    salvos.push({ id: p.id, tipo: p.tipo || 'mesa', restaurante: RESTAURANTE, em: Date.now() });
                    cupons[p.id] = p;
                    adicionou = true;
                }
            }
            if (adicionou) gravar();
        } catch (e) { /* falha silenciosa se offline */ }
    }

    // Chamada pelo carrinho depois de enviar um pedido
    window.acompanharPedido = (id, tipo) => {
        if (!salvos.some(p => p.id === id && p.restaurante === RESTAURANTE)) {
            salvos.push({ id, tipo, restaurante: RESTAURANTE, em: Date.now() });
            gravar();
        }
        iniciar();
        atualizar();
        abrirJanela();
    };
    window.atualizarAcompanhamento = atualizar;

    // Inicialização ao abrir/recarregar a página
    (async () => {
        desenhar();
        await sincronizarPedidosDaMesa();
        desenhar();
        if (meus().length) {
            iniciar();
            atualizar();
        }
    })();
})();
