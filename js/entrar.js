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