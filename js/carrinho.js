// — a sacola: itens, tela e escolhas do cliente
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
            alert(`Quantidade máxima por prato: ${MAX_QUANTIDADE_POR_PRATO}.`);
            return;
        }
        itemExistente.quantidade++;
    } else {
        carrinho.push({ id, nome: nomePrato, preco, quantidade: 1 });
    }

    atualizarBadgeCarrinho();
    alert(`🛒 ${nomePrato} adicionado à sua sacola!`); // trocar depois por uma tela de sucesso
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
// Chamada pelo botão "Finalizar Pedido" do HTML
async function enviarPedidoFinal() {
    if (carrinho.length === 0) {
        alert('Sua sacola está vazia!');
        return;
    }

    const opcoes = lerOpcoesDoPedido();
    if (opcoes.erro) {
        alert(opcoes.erro);
        return;
    }

    const botao = document.getElementById('btn-enviar-pedido');
    if (botao) botao.disabled = true; // evita clique duplo

    try {
        // O carrinho informa a forma de pagamento e os itens ao pedido.js
        const resultado = await enviarPedido({
            tipoPedido: opcoes.tipoPedido,
            identificador: opcoes.identificador,
            formaPagamento: opcoes.formaPagamento,
            itens: carrinho.map(({ id, quantidade }) => ({ id, quantidade })),
        });

        if (resultado.motivo === 'ocupado') return; // já há um envio em andamento

        if (resultado.motivo === 'sem-login') {
            alert(resultado.mensagem);
            fecharCarrinho();
            abrirAuth();                                                                   //   ??????????????????????????????????????
            return; // a sacola é mantida
        }

        if (!resultado.ok) {
            alert(resultado.mensagem); // a sacola é mantida para tentar de novo
            return;
        }

        const { dados } = resultado;
        const total = Number.isFinite(dados.total) ? ` Total: ${formatarReais(dados.total)}.` : '';
        const quando = dados.statusPagamento === 'pago'
            ? 'Pagamento confirmado.'
            : 'O pagamento é feito no local.';
        alert(
            dados.repetido
                ? `Seu pedido #${dados.pedidoId} já tinha sido enviado.${total}`
                : `✅ Pedido #${dados.pedidoId} enviado para a cozinha!${total} ${quando}`
        );

        limparCarrinho();
        fecharCarrinho();
    } finally {
        if (botao) botao.disabled = false;
    }
}