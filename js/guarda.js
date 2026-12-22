// guarda.js — só deixa a tela abrir para quem está logado com a função certa.
// Uso (no <head>, depois do config.js):  <script src="/js/guarda.js" data-papeis="dono,admin"></script>
// Atenção: isto evita acesso por engano. Quem protege os DADOS é a API, que confere o login a cada pedido.
(() => {
    const permitidos = (document.currentScript.dataset.papeis || '').split(',');
    document.documentElement.hidden = true; // a tela fica escondida até a conferência terminar

    const voltar = () => {
        sessionStorage.removeItem('painel_sessao');
        location.replace('/paginas/entrar.html');
    };

    async function conferir() {
        const sessao = JSON.parse(sessionStorage.getItem('painel_sessao') || 'null');
        if (!sessao) return voltar();
        try {
            // pergunta à API quem é o dono do token: confere se a sessão ainda vale e qual é a função hoje
            const r = await fetch(`${API_PRODUCAO}/api/eu`, { headers: { Authorization: `Bearer ${sessao.token}`, ...CABECALHOS_API } });
            if (!r.ok) return voltar();
            const { usuario } = await r.json();
            if (usuario.papel !== 'dono' && !permitidos.includes(usuario.papel)) return voltar();
            document.documentElement.hidden = false;
        } catch (e) {
            voltar();
        }
    }
    conferir();

    // voltar pelo botão do navegador depois de sair não pode mostrar a tela guardada
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
})();