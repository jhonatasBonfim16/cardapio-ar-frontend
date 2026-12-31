// guarda.js — guarda de sessão baseado em cookie HttpOnly (sem token em storage).
const API = window.API_PRODUCAO ?? '';
const CABECALHOS = window.CABECALHOS_API ?? {};
const TIMEOUT_MS = 8000;
const SCRIPT_ATUAL = document.currentScript;

function limparStorageLegado() {
    for (const chave of ['painel_sessao', 'token', 'auth_token']) {
        try { sessionStorage.removeItem(chave); } catch {}
        try { localStorage.removeItem(chave); } catch {}
    }
}

function cabecalhosLogout() {
    const slug = String(window.RESTAURANTE_SLUG ?? CABECALHOS['X-Restaurante'] ?? '').trim();
    return {
        ...CABECALHOS,
        ...(slug ? { 'X-Restaurante': slug } : {}),
    };
}

function redirecionarLogin() {
    limparStorageLegado();
    const voltar = encodeURIComponent(location.pathname + location.search);
    location.replace(`/paginas/entrar?voltar=${voltar}`);
}

function exibirAviso(titulo, texto, mostrarTentar = false) {
    document.documentElement.style.visibility = 'visible';
    const alvo = document.body ?? document.documentElement;
    alvo.replaceChildren();

    const caixa = document.createElement('main');
    caixa.style.cssText = 'max-width:460px;margin:12vh auto;padding:2rem;text-align:center;font-family:system-ui,sans-serif';

    const h1 = document.createElement('h1');
    h1.textContent = titulo;
    h1.style.marginBottom = '.5rem';

    const p = document.createElement('p');
    p.textContent = texto;
    p.style.color = '#666';

    caixa.append(h1, p);

    if (mostrarTentar) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Tentar novamente';
        btn.style.cssText = 'margin-top:1rem;padding:.65rem 1.2rem;cursor:pointer';
        btn.addEventListener('click', () => location.reload());
        caixa.append(btn);
    }

    alvo.append(caixa);
}

async function sairNoServidor() {
    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);
    try {
        await fetch(`${API}/api/usuario/logout`, {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: cabecalhosLogout(),
            signal: controlador.signal,
        });
    } catch {}
    finally {
        clearTimeout(timer);
    }
}

function papelAutorizado(papel, permitidos, donoPassaTudo) {
    if (!papel) return false;
    if (permitidos.length === 0) return true;
    if (donoPassaTudo && papel === 'dono') return true;
    return permitidos.includes(papel);
}

window.sessaoPronta = (async () => {
    limparStorageLegado();

    const params = new URLSearchParams(location.search);
    if (params.get('sair') === '1') {
        await sairNoServidor();
        location.replace('/paginas/entrar');
        return null;
    }

    const permitidos = (SCRIPT_ATUAL?.dataset.papeis ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    const donoPassaTudo = SCRIPT_ATUAL?.dataset.donoLivre === 'true';

    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);

    let resp;
    try {
        resp = await fetch(`${API}/api/eu`, {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { ...CABECALHOS },
            signal: controlador.signal,
        });
    } catch {
        exibirAviso(
            'Servidor indisponível',
            'Não foi possível verificar sua sessão agora. Tente novamente em instantes.',
            true
        );
        return null;
    } finally {
        clearTimeout(timer);
    }

    if (resp.status === 401) {
        redirecionarLogin();
        return null;
    }

    let dados = null;
    try {
        dados = await resp.json();
    } catch {
        if (resp.ok) {
            exibirAviso('Resposta inválida', 'Falha ao ler os dados da sessão.', true);
            return null;
        }
    }

    if (resp.status === 403) {
        exibirAviso(
            'Acesso negado',
            dados?.message || 'Sua conta está bloqueada ou sem permissão para esta área.',
            false
        );
        return null;
    }

    if (!resp.ok) {
        exibirAviso(
            'Falha na sessão',
            dados?.message || 'Não foi possível validar sua sessão.',
            true
        );
        return null;
    }

    const usuario = dados?.usuario ?? dados;
    const papel = typeof usuario?.papel === 'string' ? usuario.papel.trim().toLowerCase() : '';

    if (!papelAutorizado(papel, permitidos, donoPassaTudo)) {
        exibirAviso('Sem permissão', 'Seu perfil não tem acesso a esta área.', false);
        return null;
    }

    document.documentElement.style.visibility = 'visible';
    window.dispatchEvent(new CustomEvent('guarda:ok', { detail: usuario }));
    return usuario;
})();