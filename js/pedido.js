// pedido.js — comunicação com a API de pedidos (sem mexer na tela)
// Depende de: config.js (API_PRODUCAO, CABECALHOS_API, MESA, CHAVE_MESA, DISPOSITIVO_ID)
//
// enviarPedido({ modo: 'mesa' | 'delivery', itens, separado?, endereco?, formaPagamento? })
//   itens: [{ id, quantidade }]  (nome e preço são calculados pelo servidor)
//   Devolve { ok: true, dados } ou { ok: false, motivo, mensagem }
//   motivo: 'ocupado' | 'sem-login' | 'mesa-em-uso' | 'recusado' | 'rede'
// consultarPedido(id, tipo) -> { ok, status, pedido }   (status do pedido e cupom)

let envioEmAndamento = false;
let tentativa = { assinatura: null, chave: null };

function obterCookie(nome) {
    const par = document.cookie.split('; ').find(c => c.startsWith(`${nome}=`));
    return par ? decodeURIComponent(par.slice(nome.length + 1)) : null;
}

function gerarChave() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`; // aparelhos mais antigos
}

// A chave de idempotência acompanha o CONTEÚDO do pedido: repetir o mesmo envio reaproveita a chave,
// e a API devolve o pedido que já criou em vez de criar outro.
function chaveDaTentativa(corpo) {
    const assinatura = JSON.stringify(corpo);
    if (tentativa.assinatura !== assinatura) tentativa = { assinatura, chave: gerarChave() };
    return tentativa.chave;
}

async function enviarPedido({ modo, itens, separado, endereco, formaPagamento }) {
    if (envioEmAndamento) return { ok: false, motivo: 'ocupado' };

    const mesa = modo === 'mesa';
    const token = obterCookie('token_cardapio');
    if (!mesa && !token) {
        return { ok: false, motivo: 'sem-login', mensagem: 'Para pedir entrega, você precisa estar conectado à sua conta.' };
    }

    const corpo = mesa
        ? { mesa: MESA, k: CHAVE_MESA, dispositivoId: DISPOSITIVO_ID, itens, ...(separado ? { separado: true } : {}) }
        : { endereco, formaPagamento, itens, dispositivoId: DISPOSITIVO_ID };
    const chave = chaveDaTentativa(corpo);

    envioEmAndamento = true;
    try {
        const resposta = await fetch(`${API_PRODUCAO}/api/pedidos/${mesa ? 'mesa' : 'delivery'}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...CABECALHOS_API,
                'Idempotency-Key': chave,
                ...(!mesa && token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(corpo),
        });

        if (resposta.status === 401) {
            return { ok: false, motivo: 'sem-login', mensagem: 'Sua sessão expirou. Entre na sua conta para pedir.' };
        }
        let dados = {};
        try { dados = await resposta.json(); } catch (e) { /* sem corpo JSON */ }

        if (resposta.status === 409 && dados.codigo === 'MESA_EM_USO') {
            return { ok: false, motivo: 'mesa-em-uso', mensagem: dados.message };
        }
        if (!resposta.ok) {
            return { ok: false, motivo: 'recusado', mensagem: dados.message || 'Erro ao processar o pedido.' };
        }
        tentativa = { assinatura: null, chave: null }; // o próximo pedido começa do zero
        return { ok: true, dados };
    } catch (erro) {
        console.error('Erro ao enviar o pedido:', erro);
        return { ok: false, motivo: 'rede', mensagem: 'Erro de comunicação com o servidor. Sua sacola foi mantida, tente novamente.' };
    } finally {
        envioEmAndamento = false;
    }
}

// Status e cupom de um pedido. Mesa: só o aparelho que pediu vê. Delivery: só o dono da conta.
async function consultarPedido(id, tipo) {
    try {
        const token = obterCookie('token_cardapio');
        const resposta = tipo === 'mesa'
            ? await fetch(`${API_PRODUCAO}/api/pedidos/mesa/${id}?d=${encodeURIComponent(DISPOSITIVO_ID)}`, { headers: CABECALHOS_API })
            : await fetch(`${API_PRODUCAO}/api/pedidos/${id}/status`, { headers: { ...CABECALHOS_API, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
        const dados = await resposta.json().catch(() => ({}));
        return { ok: resposta.ok, status: resposta.status, pedido: dados.pedido };
    } catch (e) {
        return { ok: false, status: 0 };
    }
}