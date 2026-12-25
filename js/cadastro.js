// cadastro.js — conta do cliente: cadastro e login
// Depende de: config.js (API_PRODUCAO)

// Variável de controle: 'login' ou 'cadastro'
let modoAuthAtual = 'cadastro';

function abrirAuth() {
    document.getElementById('modal-auth').classList.add('ativo');
}

function fecharAuth() {
    document.getElementById('modal-auth').classList.remove('ativo');
}

function alternarModoAuth() {
    const titulo = document.getElementById('auth-titulo');
    const wrapperNome = document.getElementById('wrapper-nome');
    const btnEnviar = document.getElementById('btn-auth-enviar');
    const linkAlternar = document.getElementById('auth-alternar');
    const inputNome = document.getElementById('auth-nome');

    if (modoAuthAtual === 'cadastro') {
        modoAuthAtual = 'login';
        titulo.innerText = 'Entrar no Sistema';
        wrapperNome.style.display = 'none';
        inputNome.removeAttribute('required');
        btnEnviar.innerText = 'Entrar';
        linkAlternar.innerText = 'Não tem conta? Cadastre-se aqui';
    } else {
        modoAuthAtual = 'cadastro';
        titulo.innerText = 'Criar uma Conta';
        wrapperNome.style.display = 'block';
        inputNome.setAttribute('required', 'true');
        btnEnviar.innerText = 'Criar Conta';
        linkAlternar.innerText = 'Já tem conta? Faça login aqui';
    }
}

// Chama a API e devolve { ok, dados }. Nunca lança erro por causa de resposta sem JSON.
// Sem credentials: 'include' — o token viaja no cabeçalho Authorization, e o CORS da API não usa cookies.
async function chamarApi(caminho, corpo) {
    const resposta = await fetch(`${API_PRODUCAO}${caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...CABECALHOS_API },
        body: JSON.stringify(corpo),
    });

    let dados = {};
    try {
        dados = await resposta.json();
    } catch (e) { /* resposta sem corpo JSON */ }

    return { ok: resposta.ok, dados };
}

// Guarda o token por 7 dias (o mesmo prazo do token no servidor).
// Atenção: um cookie criado por JavaScript pode ser lido por JavaScript. A solução definitiva
// é o cookie HttpOnly definido pela API, que exige front e API no mesmo domínio.
function salvarToken(token) {
    const dias = 7;
    const expira = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
    document.cookie = `token_cardapio=${token}; expires=${expira.toUTCString()}; path=/; SameSite=Lax; Secure`;
}

async function enviarAutenticacao(event) {
    event.preventDefault();

    const botao = document.getElementById('btn-auth-enviar');
    const nome = document.getElementById('auth-nome').value.trim();
    const email = document.getElementById('auth-email').value.trim().toLowerCase();
    const password = document.getElementById('auth-senha').value;

    if (modoAuthAtual === 'cadastro' && password.length < 8) {
        await avisar('A senha deve ter pelo menos 8 caracteres.', { tipo: 'erro' });
        return;
    }

    botao.disabled = true; // evita clique duplo

    try {
        // 1. No cadastro, cria a conta primeiro (a API não devolve token nessa etapa)
        if (modoAuthAtual === 'cadastro') {
            const cadastro = await chamarApi('/api/usuario', { nome, email, password });
            if (!cadastro.ok) {
                await avisar(cadastro.dados.message || 'Não foi possível criar a conta.', { tipo: 'erro' });
                return;
            }
        }

        // 2. Login (também executado logo após o cadastro, para o cliente já entrar conectado)
        const login = await chamarApi('/api/usuario/login', { email, password });
        if (!login.ok || !login.dados.token) {
            await avisar(login.dados.message || 'E-mail ou senha inválidos.', { tipo: 'erro' });
            return;
        }

        salvarToken(login.dados.token);
        document.getElementById('auth-senha').value = '';
        toast(modoAuthAtual === 'cadastro' ? 'Conta criada! Você já está conectado.' : 'Bem-vindo de volta!');
        fecharAuth();
    } catch (erro) {
        console.error(erro);
        await avisar('Erro de conexão com o servidor de autenticação.', { tipo: 'erro' });
    } finally {
        botao.disabled = false;
    }
}