// entrar.js — login único: depois de entrar, cada pessoa vai direto para a sua tela.

// "Sair" dos menus leva para cá com ?sair=1: apaga a sessão da equipe e o login do cliente
if (new URLSearchParams(location.search).get('sair')) {
    sessionStorage.removeItem('painel_sessao');
    localStorage.removeItem('painel_sessao');
    document.cookie = 'token_cardapio=; path=/; max-age=0; SameSite=Lax; Secure';
}
const DESTINO = {
    dono: '/paginas/dono.html',
    admin: '/paginas/admin.html',
    garcom: '/paginas/painel.html',
    cozinha: '/paginas/cozinha.html',
    caixa: '/paginas/painel.html',
    cliente: `/paginas/cardapio.html?r=${RESTAURANTE}`,
};

document.getElementById('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = document.getElementById('erro');
    erro.textContent = '';
    try {
        const resposta = await fetch(`${API_PRODUCAO}/api/usuario/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...CABECALHOS_API },
            body: JSON.stringify({ email: document.getElementById('email').value.trim(), password: document.getElementById('senha').value }),
        });
        const dados = await resposta.json().catch(() => ({}));
        if (!resposta.ok) { erro.textContent = dados.message || 'Não foi possível entrar.'; return; }

        // a equipe usa o mesmo formato de sessão do painel; o cliente usa o cookie do cardápio
        if (dados.usuario.papel === 'cliente') {
            document.cookie = `token_cardapio=${dados.token}; path=/; SameSite=Lax; Secure`;
        } else {
            // a tela da cozinha precisa voltar sozinha se a página for fechada: sessão guardada no aparelho
            (dados.usuario.papel === 'cozinha' ? localStorage : sessionStorage).setItem('painel_sessao', JSON.stringify({ token: dados.token, papel: dados.usuario.papel, nome: dados.usuario.nome }));
        }
        location.href = DESTINO[dados.usuario.papel] || '/';
    } catch (err) {
        erro.textContent = 'Erro de conexão com o servidor.';
    }
});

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
