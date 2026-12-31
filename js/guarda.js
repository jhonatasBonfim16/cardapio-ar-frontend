// guarda.js — só deixa a tela abrir para quem está logado com a função certa (modo estrito).
(() => {
    const scriptAtual = document.currentScript;
    const permitidos = (scriptAtual?.dataset.papeis || '')
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);

    // Bloqueia a renderização desde o primeiro milissegundo
    document.documentElement.hidden = true;
    document.documentElement.style.visibility = 'hidden';

    const CHAVE = 'painel_sessao';
    const URL_LOGIN = '/paginas/entrar';

    function lerSessao() {
        try {
            return JSON.parse(sessionStorage.getItem(CHAVE) || localStorage.getItem(CHAVE) || 'null');
        } catch (e) {
            return null;
        }
    }

    function bloquearESair(limparSessao = true) {
        if (limparSessao) {
            try { sessionStorage.removeItem(CHAVE); } catch (e) { }
            try { localStorage.removeItem(CHAVE); } catch (e) { }
        }
        // Garante que o conteúdo da página nunca fique acessível mesmo se o redirect atrasar
        if (document.body) document.body.replaceChildren();
        location.replace(URL_LOGIN);
    }

    function bloquearPorIndisponibilidade() {
        // Não apaga o token (falha temporária do servidor/rede), mas destrói o HTML da página protegida
        const exibirAviso = () => {
            const p = document.createElement('p');
            p.style.cssText = 'padding:2rem;text-align:center;font-family:sans-serif;';
            p.textContent = 'Servidor indisponível no momento. Não foi possível validar seu acesso. ';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = 'Tentar novamente';
            btn.onclick = () => location.reload();

            p.append(btn);
            document.body.replaceChildren(p);
            document.documentElement.hidden = false;
            document.documentElement.style.visibility = '';
        };

        if (document.body) exibirAviso();
        else document.addEventListener('DOMContentLoaded', exibirAviso, { once: true });
    }

    async function conferir() {
        const sessao = lerSessao();
        if (!sessao || !sessao.token) return bloquearESair(true);

        try {
            const r = await fetch(`${API_PRODUCAO}/api/eu`, {
                headers: {
                    Authorization: `Bearer ${sessao.token}`,
                    ...CABECALHOS_API,
                },
            });

            // Token inválido, expirado ou sem permissão: limpa e expulsa
            if (r.status === 401 || r.status === 403) return bloquearESair(true);

            // Qualquer outro erro do servidor (500, 502, 503, 404): nunca abre a página
            if (!r.ok) return bloquearPorIndisponibilidade();

            const dados = await r.json().catch(() => null);
            const papel = String(dados?.usuario?.papel || '').trim().toLowerCase();

            // Só entra se houver papel válido e autorizado
            if (!papel || (papel !== 'dono' && !permitidos.includes(papel))) {
                return bloquearESair(false);
            }

            // Acesso confirmado: libera a página
            document.documentElement.hidden = false;
            document.documentElement.style.visibility = '';
        } catch (e) {
            // Queda de rede ou timeout: nunca abre a página
            bloquearPorIndisponibilidade();
        }
    }

    conferir();

    // Evita mostrar página em cache ao apertar "Voltar" no navegador após sair
    window.addEventListener('pageshow', (e) => {
        if (e.persisted) location.reload();
    });
})();
