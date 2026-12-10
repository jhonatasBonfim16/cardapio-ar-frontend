// pedido.js — comunicação com a API de pedidos
//
// Responsabilidade: enviar o pedido ao servidor e devolver o resultado.
// Não mexe na tela (sem alert, sem DOM): quem chama decide o que mostrar.
// Depende de: config.js (API_PRODUCAO)
//
// Expõe:
//   enviarPedido({ tipoPedido, identificador, formaPagamento, itens })
//     itens: [{ id, quantidade }]  (nome e preço são calculados pelo servidor)
//     Devolve { ok: true, dados }
//          ou { ok: false, motivo, mensagem }
//     motivo: 'ocupado' | 'sem-login' | 'recusado' | 'rede'

let envioEmAndamento = false;
let tentativa = { assinatura: null, chave: null };

function obterCookie(nome) {
    const par = document.cookie.split('; ').find(c => c.startsWith(`${nome}=`));
    return par ? decodeURIComponent(par.slice(nome.length + 1)) : null;
}

function gerarChave() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`; // aparelhos mais antigos
}

// A chave de idempotência acompanha o CONTEÚDO do pedido: repetir o mesmo envio
// (clique duplo, rede instável) reaproveita a chave, e a API devolve o pedido que
// já criou em vez de criar outro. Mudou o conteúdo, muda a chave.
function chaveDaTentativa(corpo) {
    const assinatura = JSON.stringify(corpo);
    if (tentativa.assinatura !== assinatura) {
        tentativa = { assinatura, chave: gerarChave() };
    }
    return tentativa.chave;
}

async function enviarPedido({ tipoPedido, identificador, formaPagamento, itens }) {
    if (envioEmAndamento) return { ok: false, motivo: 'ocupado' };

    const token = obterCookie('token_cardapio');
    if (!token) {
        return {
            ok: false,
            motivo: 'sem-login',
            mensagem: 'Para finalizar o seu pedido, você precisa estar conectado à sua conta.',
        };
    }

    const corpo = { tipoPedido, identificador, formaPagamento, itens };
    const chave = chaveDaTentativa(corpo);

    envioEmAndamento = true;
    try {
        const resposta = await fetch(`${API_PRODUCAO}/api/pedidos`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'Idempotency-Key': chave,
            },
            body: JSON.stringify(corpo),
        });

        if (resposta.status === 401) {
            return {
                ok: false,
                motivo: 'sem-login',
                mensagem: 'Sua sessão expirou. Entre na sua conta para finalizar o pedido.',
            };
        }

        let dados = {};
        try {
            dados = await resposta.json();
        } catch (e) { /* resposta sem corpo JSON */ }

        if (!resposta.ok) {
            return {
                ok: false,
                motivo: 'recusado',
                mensagem: dados.message || 'Erro ao processar o pedido.',
            };
        }

        tentativa = { assinatura: null, chave: null }; // o próximo pedido começa do zero
        return { ok: true, dados };
    } catch (erro) {
        console.error('Erro ao enviar o pedido:', erro);
        return {
            ok: false,
            motivo: 'rede',
            mensagem: 'Erro de comunicação com o servidor. Sua sacola foi mantida, tente novamente.',
        };
    } finally {
        envioEmAndamento = false;
    }
}