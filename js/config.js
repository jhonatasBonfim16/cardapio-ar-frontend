// config.js — valores usados por vários arquivos. Carregue este arquivo primeiro.
const API_PRODUCAO = 'https://cardapio-ar-backend.onrender.com';

// Restaurante deste site: vem do endereço (?r=nome-do-restaurante). Sem isso, usa o padrão.
// A API usa este cabeçalho nas rotas públicas (cardápio, cadastro e login).
const RESTAURANTE = (new URLSearchParams(location.search).get('r') || 'meu-restaurante').toLowerCase();
const CABECALHOS_API = { 'X-Restaurante': RESTAURANTE };

// Cliente na mesa: o QR leva ?mesa=7&k=chave. O aparelho ganha um código aleatório, guardado no navegador.
const MESA = Number(new URLSearchParams(location.search).get('mesa')) || null;
const CHAVE_MESA = new URLSearchParams(location.search).get('k') || new URLSearchParams(location.search).get('chave') || '';
const MODO_MESA = Boolean(MESA && CHAVE_MESA);
const DISPOSITIVO_ID = (() => {
    try {
        let id = localStorage.getItem('dispositivo_id');
        if (!id) {
            id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}-aparelho`;
            localStorage.setItem('dispositivo_id', id);
        }
        return id;
    } catch (e) {
        return `sessao-${Math.random().toString(36).slice(2, 14)}-aparelho`; // navegador sem armazenamento
    }
})();