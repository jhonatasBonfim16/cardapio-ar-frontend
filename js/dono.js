// dono.js — painel do dono (gestão de pratos com cookie HttpOnly).
const API = window.API_PRODUCAO ?? '';
const CABECALHOS_API = window.CABECALHOS_API ?? {};

function cabecalhosLogoutDono() {
    const base = typeof CABECALHOS_API === 'object' && CABECALHOS_API ? CABECALHOS_API : {};
    const slug = String(window.RESTAURANTE_SLUG ?? base['X-Restaurante'] ?? '').trim();
    return {
        ...base,
        ...(slug ? { 'X-Restaurante': slug } : {}),
    };
}

function limparStorageLegado() {
    for (const chave of ['painel_sessao', 'token', 'auth_token']) {
        try { sessionStorage.removeItem(chave); } catch {}
        try { localStorage.removeItem(chave); } catch {}
    }
}

async function apiDono(caminho, opcoes = {}) {
    const headers = {
        ...(opcoes.headers ?? {}),
    };
    const isFormData = opcoes.body instanceof FormData;
    if (!isFormData && opcoes.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    const resp = await fetch(`${API}${caminho}`, {
        ...opcoes,
        credentials: 'include',
        cache: 'no-store',
        headers,
    });

    if (resp.status === 401) {
        limparStorageLegado();
        location.replace(`/paginas/entrar?voltar=${encodeURIComponent(location.pathname + location.search)}`);
        return { ok: false, status: 401, dados: null };
    }

    let dados = null;
    try {
        dados = await resp.json();
    } catch {}

    return { ok: resp.ok, status: resp.status, dados };
}

async function realizarLogout() {
    try {
        await fetch(`${API}/api/usuario/logout`, {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: cabecalhosLogoutDono(),
        });
    } catch {}
    limparStorageLegado();
    location.replace('/paginas/entrar');
}

function registrarLogout() {
    document.querySelectorAll('[data-acao="sair"], #btn-sair').forEach((btn) => {
        btn.addEventListener('click', async (ev) => {
            ev.preventDefault();
            btn.disabled = true;
            await realizarLogout();
        });
    });
}

function exibirMensagem(el, texto, erro = false) {
    if (!el) return;
    el.textContent = texto || '';
    el.dataset.estado = erro ? 'erro' : 'ok';
}

function formatarPreco(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return 'R$ 0,00';
    return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function criarElementoPrato(prato, callbacks) {
    const item = document.createElement('article');
    item.className = 'prato-item';
    item.dataset.id = String(prato.id);
    if (!prato.ativo) item.classList.add('inativo');

    const topo = document.createElement('div');
    topo.className = 'prato-topo';

    if (prato.foto) {
        const img = document.createElement('img');
        img.src = prato.foto;
        img.alt = prato.nome || 'Foto do prato';
        img.loading = 'lazy';
        topo.append(img);
    }

    const info = document.createElement('div');
    const titulo = document.createElement('h3');
    titulo.textContent = prato.nome;
    const meta = document.createElement('p');
    meta.textContent = `${prato.categoria ?? ''} · ${formatarPreco(prato.preco)}`;
    info.append(titulo, meta);

    if (prato.descricao) {
        const desc = document.createElement('p');
        desc.textContent = prato.descricao;
        info.append(desc);
    }

    topo.append(info);
    item.append(topo);

    const acoes = document.createElement('div');
    acoes.className = 'prato-acoes';

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.textContent = 'Editar';
    btnEditar.addEventListener('click', () => callbacks.onEditar(prato));

    const btnAtivo = document.createElement('button');
    btnAtivo.type = 'button';
    btnAtivo.textContent = prato.ativo ? 'Ocultar' : 'Ativar';
    btnAtivo.addEventListener('click', () => callbacks.onAlternarAtivo(prato));

    const btnApagar = document.createElement('button');
    btnApagar.type = 'button';
    btnApagar.textContent = 'Apagar';
    btnApagar.addEventListener('click', () => callbacks.onApagar(prato));

    acoes.append(btnEditar, btnAtivo, btnApagar);
    item.append(acoes);

    return item;
}

function iniciarPainelDono(usuario) {
    registrarLogout();

    const listaEl = document.querySelector('#lista-pratos');
    const planoEl = document.querySelector('#resumo-plano');
    const avisoEl = document.querySelector('#aviso-dono');
    const form = document.querySelector('#form-prato');
    const inputId = document.querySelector('#prato-id');
    const inputNome = document.querySelector('#prato-nome');
    const inputPreco = document.querySelector('#prato-preco');
    const inputCategoria = document.querySelector('#prato-categoria');
    const inputDescricao = document.querySelector('#prato-descricao');
    const inputFoto = document.querySelector('#prato-foto');
    const inputGlb = document.querySelector('#prato-modelo3d');
    const inputUsdz = document.querySelector('#prato-modelo3d-ios');
    const btnSalvar = document.querySelector('#btn-salvar-prato');
    const btnCancelar = document.querySelector('#btn-cancelar-edicao');
    const nomeUsuarioEl = document.querySelector('#nome-usuario');

    if (nomeUsuarioEl && usuario?.nome) {
        nomeUsuarioEl.textContent = usuario.nome;
    }

    function limparFormulario() {
        if (form) form.reset();
        if (inputId) inputId.value = '';
        if (btnSalvar) btnSalvar.textContent = 'Salvar prato';
        if (btnCancelar) btnCancelar.hidden = true;
    }

    function preencherEdicao(prato) {
        if (!form) return;
        if (inputId) inputId.value = String(prato.id);
        if (inputNome) inputNome.value = prato.nome ?? '';
        if (inputPreco) inputPreco.value = String(prato.preco ?? '').replace('.', ',');
        if (inputCategoria) inputCategoria.value = prato.categoria ?? '';
        if (inputDescricao) inputDescricao.value = prato.descricao ?? '';
        if (inputFoto) inputFoto.value = '';
        if (inputGlb) inputGlb.value = '';
        if (inputUsdz) inputUsdz.value = '';
        if (btnSalvar) btnSalvar.textContent = 'Atualizar prato';
        if (btnCancelar) btnCancelar.hidden = false;
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function carregarPratos() {
        const res = await apiDono('/api/dono/pratos', { method: 'GET' });
        if (!res.ok) {
            if (res.status !== 401) {
                exibirMensagem(avisoEl, res.dados?.message || 'Erro ao carregar pratos.', true);
            }
            return;
        }

        const plano = res.dados?.plano;
        if (planoEl && plano) {
            const limite = plano.maxPratos === null ? 'ilimitados' : plano.maxPratos;
            planoEl.textContent = `Plano ${plano.nome}: ${plano.usados} / ${limite} pratos`;
        }

        if (listaEl) {
            listaEl.replaceChildren();
            const pratos = Array.isArray(res.dados?.pratos) ? res.dados.pratos : [];
            if (pratos.length === 0) {
                const vazio = document.createElement('p');
                vazio.textContent = 'Nenhum prato cadastrado ainda.';
                listaEl.append(vazio);
                return;
            }

            for (const prato of pratos) {
                listaEl.append(
                    criarElementoPrato(prato, {
                        onEditar: preencherEdicao,
                        onAlternarAtivo: async (p) => {
                            const r = await apiDono(`/api/dono/pratos/${p.id}/ativo`, { method: 'PATCH' });
                            if (!r.ok) {
                                exibirMensagem(avisoEl, r.dados?.message || 'Erro ao alterar status.', true);
                                return;
                            }
                            await carregarPratos();
                        },
                        onApagar: async (p) => {
                            if (!confirm(`Apagar "${p.nome}"?`)) return;
                            const r = await apiDono(`/api/dono/pratos/${p.id}`, { method: 'DELETE' });
                            if (!r.ok) {
                                exibirMensagem(avisoEl, r.dados?.message || 'Erro ao apagar prato.', true);
                                return;
                            }
                            exibirMensagem(avisoEl, 'Prato apagado.');
                            await carregarPratos();
                        },
                    })
                );
            }
        }
    }

    if (btnCancelar) {
        btnCancelar.addEventListener('click', limparFormulario);
    }

    if (form) {
        form.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            if (btnSalvar) btnSalvar.disabled = true;
            exibirMensagem(avisoEl, '');

            const fd = new FormData();
            fd.append('nome', inputNome?.value ?? '');
            fd.append('preco', inputPreco?.value ?? '');
            fd.append('categoria', inputCategoria?.value ?? '');
            fd.append('descricao', inputDescricao?.value ?? '');
            if (inputFoto?.files?.[0]) fd.append('foto', inputFoto.files[0]);
            if (inputGlb?.files?.[0]) fd.append('modelo3d', inputGlb.files[0]);
            if (inputUsdz?.files?.[0]) fd.append('modelo3d_ios', inputUsdz.files[0]);

            const id = (inputId?.value ?? '').trim();
            const url = id ? `/api/dono/pratos/${id}` : '/api/dono/pratos';
            const method = id ? 'PUT' : 'POST';

            const res = await apiDono(url, { method, body: fd });
            if (btnSalvar) btnSalvar.disabled = false;

            if (!res.ok) {
                exibirMensagem(avisoEl, res.dados?.message || 'Erro ao salvar prato.', true);
                return;
            }

            limparFormulario();
            exibirMensagem(avisoEl, id ? 'Prato atualizado!' : 'Prato cadastrado!');
            await carregarPratos();
        });
    }

    carregarPratos();
}

window.addEventListener('guarda:ok', (ev) => {
    iniciarPainelDono(ev.detail);
});