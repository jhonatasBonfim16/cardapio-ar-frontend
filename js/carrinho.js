// carrinho.js — a sacola: itens, tela e escolhas do cliente
//
// Responsabilidade: tudo que é do carrinho. Guarda os itens, desenha a sacola, lê as
// escolhas do cliente (mesa ou entrega, forma de pagamento) e, ao finalizar, entrega
// tudo ao pedido.js, que fala com a API.
// O carrinho do navegador serve só para mostrar a prévia: o preço de verdade é
// calculado pela API no momento do pedido.
//
// Depende de: pedido.js (enviarPedido) e cadastro.js (abrirAuth)

let carrinho = [];

const MAX_QUANTIDADE_POR_PRATO = 20;
const URL_ICONE_LIXEIRA =
    'https://spxiyxxvconegivsvjam.supabase.co/storage/v1/object/public/cardapio-midia/lixeira%20icon.png';

function formatarReais(valor) {
    return `R$ ${Number(valor).toFixed(2).replace('.', ',')}`;
}

// ================== ITENS ==================
// Chamada pelo botão "Adicionar ao Pedido" de cada card (main.js)
function adicionarAoPedido(id, nomePrato, precoOriginal) {
    const preco = Number.isFinite(precoOriginal) ? precoOriginal : 0;
    const itemExistente = carrinho.find(item => item.id === id);

    if (itemExistente) {
        if (itemExistente.quantidade >= MAX_QUANTIDADE_POR_PRATO) {
            toast(`Quantidade máxima por prato: ${MAX_QUANTIDADE_POR_PRATO}.`);
            return;
        }
        itemExistente.quantidade++;
    } else {
        carrinho.push({ id, nome: nomePrato, preco, quantidade: 1 });
    }

    atualizarBadgeCarrinho();
    toast(`${nomePrato} adicionado à sacola`);
}

function removerItem(index) {
    carrinho.splice(index, 1); // remove O item clicado (antes removia sempre o último)
    atualizarBadgeCarrinho();
    renderizarItensCarrinho();
}

function limparCarrinho() {
    carrinho = [];
    atualizarBadgeCarrinho();
    renderizarItensCarrinho();
}

// ================== TELA ==================
function atualizarBadgeCarrinho() {
    const totalItens = carrinho.reduce((soma, item) => soma + item.quantidade, 0);
    const badge = document.getElementById('contador-carrinho');
    if (!badge) return;

    badge.textContent = totalItens;
    if (totalItens > 0) {
        badge.classList.add('visivel');
        badge.classList.add('pulso');
        setTimeout(() => badge.classList.remove('pulso'), 200);
    } else {
        badge.classList.remove('visivel');
    }
}

function abrirCarrinho() {
    document.getElementById('modal-carrinho').classList.add('ativo');
    renderizarItensCarrinho();
}

function fecharCarrinho() {
    document.getElementById('modal-carrinho').classList.remove('ativo');
}

// Monta a lista com createElement e textContent: o nome do prato nunca é lido como HTML
function renderizarItensCarrinho() {
    const container = document.getElementById('itens-carrinho');
    const totalTxt = document.getElementById('preco-total-carrinho');
    container.replaceChildren();

    if (carrinho.length === 0) {
        const vazio = document.createElement('p');
        vazio.className = 'carrinho-vazio';
        vazio.textContent = 'Sua sacola está vazia.';
        container.appendChild(vazio);
        totalTxt.textContent = formatarReais(0);
        return;
    }

    let total = 0;

    carrinho.forEach((item, index) => {
        const subtotal = item.preco * item.quantidade;
        total += subtotal;

        const linha = document.createElement('div');
        linha.id = `item-${index}`;
        linha.className = 'item-carrinho-linha';

        const info = document.createElement('div');
        const titulo = document.createElement('h4');
        titulo.textContent = item.nome;
        const detalhe = document.createElement('small');
        detalhe.textContent = `${formatarReais(item.preco)} x ${item.quantidade}`;
        info.append(titulo, detalhe);

        const valor = document.createElement('strong');
        valor.textContent = formatarReais(subtotal);

        const areaLixeira = document.createElement('div');
        const icone = document.createElement('img');
        icone.src = URL_ICONE_LIXEIRA;
        icone.alt = `Remover ${item.nome}`;
        icone.width = 18;
        icone.height = 18;
        icone.style.cursor = 'pointer';
        icone.addEventListener('click', () => removerItem(index));
        areaLixeira.appendChild(icone);

        linha.append(info, valor, areaLixeira);
        container.appendChild(linha);
    });

    totalTxt.textContent = formatarReais(total);
}

// Chamada pelas opções "Mesa" e "Entrega" do HTML
function alternarCamposPedido(tipo) {
    const input = document.getElementById('input-identificador');
    if (tipo === 'mesa') {
        input.type = 'number';
        input.placeholder = 'Digite o número da sua mesa';
    } else {
        input.type = 'text';
        input.placeholder = 'Digite seu endereço de entrega';
    }
    input.value = '';
}

// ================== ESCOLHAS DO CLIENTE ==================
// Lê mesa ou entrega, o local e a forma de pagamento. Devolve { erro } se faltar algo.
function lerOpcoesDoPedido() {
    const tipo = document.querySelector('input[name="tipo-pedido"]:checked');
    if (!tipo) return { erro: 'Escolha se é consumo na mesa ou entrega.' };

    const identificador = document.getElementById('input-identificador').value.trim();
    if (!identificador) {
        return {
            erro: tipo.value === 'mesa'
                ? 'Informe o número da sua mesa.'
                : 'Informe o endereço de entrega.',
        };
    }

    const pagamento = document.querySelector('input[name="metodo-pagamento"]:checked');
    if (!pagamento) return { erro: 'Escolha a forma de pagamento.' };

    return {
        tipoPedido: tipo.value,
        identificador,
        formaPagamento: pagamento.value,
    };
}

// ================== FINALIZAR ==================
// Na mesa (QR): o pedido espera o garçom confirmar, e o cliente acompanha em "Meus pedidos".
// Delivery: login obrigatório, e o pedido vai direto para a cozinha.
function prepararModoMesa() {
    if (!MODO_MESA) return;
    const esconder = (el) => { if (el) el.style.display = 'none'; };
    esconder(document.querySelector('input[name="tipo-pedido"]')?.closest('.opcoes-entrega'));
    esconder(document.getElementById('campo-dinamico-pedido'));
    const pagamento = document.querySelector('input[name="metodo-pagamento"]')?.closest('.opcoes-entrega');
    esconder(pagamento);
    if (pagamento?.parentElement && !pagamento.parentElement.classList.contains('modal-footer')) esconder(pagamento.parentElement);
    const botao = document.getElementById('btn-enviar-pedido');
    if (botao) botao.textContent = 'Enviar pedido';
}
prepararModoMesa();

// Chamada pelo botão "Finalizar Pedido" do HTML
async function enviarPedidoFinal() {
    if (carrinho.length === 0) {
        await avisar('Sua sacola está vazia.', { titulo: 'Sacola vazia' });
        return;
    }
    const itens = carrinho.map(({ id, quantidade }) => ({ id, quantidade }));

    let delivery = null;
    if (!MODO_MESA) {
        const opcoes = lerOpcoesDoPedido();
        if (opcoes.erro) { await avisar(opcoes.erro, { titulo: 'Falta uma informação', tipo: 'erro' }); return; }
        if (opcoes.tipoPedido === 'mesa') {
            await avisar('Para pedir na mesa, escaneie o QR code da sua mesa.', { titulo: 'Escaneie o QR da mesa', tipo: 'erro' });
            return;
        }
        delivery = { endereco: opcoes.identificador, formaPagamento: opcoes.formaPagamento };
    }

    const botao = document.getElementById('btn-enviar-pedido');
    if (botao) botao.disabled = true; // evita clique duplo

    try {
        let resultado = await enviarPedido(MODO_MESA ? { modo: 'mesa', itens } : { modo: 'delivery', itens, ...delivery });

        // Outro aparelho já está pedindo para esta mesa: o cliente decide se pede separado
        if (resultado.motivo === 'mesa-em-uso') {
            const separado = await confirmar(`${resultado.mensagem}\n\nA equipe vai confirmar o pedido separado.`,
                { titulo: 'Mesa em uso', sim: 'Pedir separado', nao: 'Cancelar' });
            if (!separado) return;
            resultado = await enviarPedido({ modo: 'mesa', itens, separado: true });
        }

        if (resultado.motivo === 'ocupado') return; // já há um envio em andamento
        if (resultado.motivo === 'sem-login') {
            fecharCarrinho();
            await avisar(resultado.mensagem, { titulo: 'Entre na sua conta' });
            abrirAuth();
            return; // a sacola é mantida
        }
        if (!resultado.ok) {
            await avisar(resultado.mensagem, { titulo: 'Não foi possível enviar', tipo: 'erro' }); // a sacola é mantida
            return;
        }

        const { pedido, repetido } = resultado.dados;
        limparCarrinho();
        fecharCarrinho();
        toast(repetido ? `Pedido #${pedido.numero} já tinha sido enviado` : 'Pedido enviado');
        acompanharPedido(pedido.numero, pedido.tipo); // abre o acompanhamento, com o cupom
    } catch (erro) {
        console.error('Erro inesperado ao finalizar o pedido:', erro);
        await avisar('Não foi possível enviar o pedido. Tente novamente.', { titulo: 'Erro', tipo: 'erro' });
    } finally {
        if (botao) botao.disabled = false;
    }
}