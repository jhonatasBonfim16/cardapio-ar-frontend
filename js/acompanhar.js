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

    // Janelas quando algo importante acontece com o pedido; as demais mudanças viram uma mensagem rápida
    function avisarMudanca(p) {
        if (navigator.vibrate) navigator.vibrate(200);
        const n = `#${p.numero}`;
        if (p.status === 'enviado') avisar(`O pedido ${n} foi aprovado e já está na cozinha.`, { titulo: 'Pedido aprovado', tipo: 'ok' });
        else if (p.status === 'aguardando_pagamento') avisar(`O pedido ${n} está pronto! E já indo até voce. Depois apresente este cupom no caixa para pagar.`, { titulo: 'Pedido pronto', tipo: 'ok' });
        else if (p.status === 'cancelado') {
            avisar(p.motivoCancelamento === 'expirado'
                ? `O pedido ${n} não foi confirmado a tempo. Faça o pedido de novo ou chame o garçom.`
                : `O pedido ${n} foi cancelado. Se foi engano, chame o garçom.`, { titulo: 'Pedido cancelado', tipo: 'erro' });
        } else toast(`Pedido ${n}: ${p.statusTexto}`);
    }

    async function atualizar() {
        for (const p of meus().filter(x => !FINAIS.includes(cupons[x.id]?.status))) {
            const r = await consultarPedido(p.id, p.tipo);
            if (r.ok && r.pedido) {
                if (cupons[p.id] && cupons[p.id].status !== r.pedido.status) avisarMudanca(r.pedido);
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

    desenhar();
    if (meus().length) { iniciar(); atualizar(); }
})();