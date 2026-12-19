// config.js — valores usados por vários arquivos. Carregue este arquivo primeiro.
const API_PRODUCAO = 'https://cardapio-ar-backend.onrender.com';

// Restaurante deste site: vem do endereço (?r=nome-do-restaurante). Sem isso, usa o padrão.
// A API usa este cabeçalho nas rotas públicas (cardápio, cadastro e login).
const RESTAURANTE = (new URLSearchParams(location.search).get('r') || 'meu-restaurante').toLowerCase();
const CABECALHOS_API = { 'X-Restaurante': RESTAURANTE };