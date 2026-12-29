// guarda.js — só deixa a tela abrir para quem está logado com a função certa.
(() => {
    const scriptAtual = document.currentScript;
    const permitidos = (scriptAtual?.dataset.papeis || '')
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);

    document.documentElement.hidden = true;

    const CHAVE = 'painel_sessao';

    function lerSessao() {
        try {
            return JSON.parse(sessionStorage.getItem(CHAVE) || localStorage.getItem(CHAVE) || 'null');
        } catch (e) {
            return null;
        }
    }

    function limparEVoltar() {
        try { sessionStorage.removeItem(CHAVE); } catch (e) { }
        try { localStorage.removeItem(CHAVE); } catch (e) { }
        location.replace('/paginas/entrar.html');
    }

    async function conferir() {
        const sessao = lerSessao();
        if (!sessao || !sessao.token) return limparEVoltar();

        try {
            const r = await fetch(`${API_PRODUCAO}/api/eu`, {
                headers: {
                    Authorization: `Bearer ${sessao.token}`,
                    ...CABECALHOS_API,
                },
            });

            // Só derruba a sessão em autenticação/permissão inválida
            if (r.status === 401 || r.status === 403) return limparEVoltar();
            if (!r.ok) {
                document.documentElement.hidden = false;
                return;
            }

            const dados = await r.json().catch(() => ({}));
            const papel = String(dados?.usuario?.papel || '').trim().toLowerCase();

            if (papel !== 'dono' && !permitidos.includes(papel)) {
                return limparEVoltar();
            }

            document.documentElement.hidden = false;
        } catch (e) {
            // Falha de rede/CORS não deve apagar o token silenciosamente
            document.body.innerHTML = '<p style="padding:2rem;text-align:center;">Erro de conexão ao verificar permissões. <button onclick="location.reload()">Tentar novamente</button></p>';
            document.documentElement.hidden = false;
        }
    }

    conferir();

    window.addEventListener('pageshow', (e) => {
        if (e.persisted) location.reload();
    });
})();