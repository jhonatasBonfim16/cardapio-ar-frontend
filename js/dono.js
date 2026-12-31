// dono.js — aba Equipe da área do dono: lista e cria as contas de garçom, cozinha, caixa e administrador.
// Depende de config.js, avisos.js e guarda.js.
const $ = (id) => document.getElementById(id);
const sessao = JSON.parse(sessionStorage.getItem('painel_sessao') || localStorage.getItem('painel_sessao') || 'null');
const FUNCOES = { garcom: 'Garçom', cozinha: 'Cozinha', caixa: 'Caixa', admin: 'Administrador', dono: 'Dono' };
const celula = (texto) => Object.assign(document.createElement('td'), { textContent: texto ?? '' });

async function api(metodo, caminho, corpo) {
    const resposta = await fetch(API_PRODUCAO + caminho, {
        method: metodo,
        headers: {
            'Content-Type': 'application/json',
            ...CABECALHOS_API,
            ...(sessao?.token ? { Authorization: `Bearer ${sessao.token}` } : {}),
        },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (resposta.status === 401) {
        sessionStorage.removeItem('painel_sessao');
        localStorage.removeItem('painel_sessao');
        location.replace('/paginas/entrar');
        return { ok: false, dados: { message: 'Sessão expirada.' } };
    }
    let dados = {};
    try { dados = await resposta.json(); } catch (e) { /* sem corpo */ }
    return { ok: resposta.ok, dados };
}

async function carregarEquipe() {
    const r = await api('GET', '/api/equipe');
    if (!r.ok) {
        $('erro-equipe').textContent = r.dados.message || 'Não foi possível carregar a equipe.';
        return;
    }
    if (r.dados.length === 0) {
        const linha = document.createElement('tr');
        const td = Object.assign(document.createElement('td'), { colSpan: 3, className: 'sub', textContent: 'Nenhum membro cadastrado ainda.' });
        linha.append(td);
        $('equipe').replaceChildren(linha);
        return;
    }
    $('equipe').replaceChildren(...r.dados.map(u => {
        const linha = document.createElement('tr');
        linha.append(celula(u.nome), celula(u.email), celula(FUNCOES[u.papel] || u.papel));
        return linha;
    }));
}

$('form-equipe').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sessao) return;
    $('erro-equipe').textContent = '';

    const botao = e.submitter || e.target.querySelector('button[type="submit"]');
    if (botao) botao.disabled = true;

    try {
        const r = await api('POST', '/api/equipe', {
            nome: $('en').value.trim(),
            email: $('ee').value.trim().toLowerCase(),
            password: $('es').value,
            papel: $('ef').value,
        });
        if (!r.ok) {
            $('erro-equipe').textContent = r.dados.message || 'Não foi possível criar a conta.';
            return;
        }
        $('form-equipe').reset();
        toast('Conta criada');
        carregarEquipe();
    } finally {
        if (botao) botao.disabled = false;
    }
});

if (sessao) carregarEquipe(); // sem sessão, o guarda.js já está levando a pessoa ao login
