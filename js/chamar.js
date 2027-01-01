// chamar.js — botão "Chamar garçom" (só aparece quando o cliente entrou pelo QR da mesa).
// Carregue depois do avisos.js. Depende de config.js (MODO_MESA, MESA, CHAVE_MESA, DISPOSITIVO_ID).
(() => {
    if (!MODO_MESA) return;

    const slugRestaurante = (
        (typeof RESTAURANTE !== 'undefined' && RESTAURANTE) ||
        new URLSearchParams(location.search).get('r') ||
        'meu-restaurante'
    ).trim().toLowerCase();

    const headersComRestaurante = {
        'X-Restaurante': slugRestaurante
    };

    const CHAVE = `chamado_${slugRestaurante}_${MESA}`;
    const ROTULOS = { aberto: 'Garçom chamado… aguarde', em_atendimento: 'Garçom a caminho' };
    let id = Number(sessionStorage.getItem(CHAVE)) || null;
    let cronometro = null;

    const botao = Object.assign(document.createElement('button'), {
        id: 'btn-chamar-garcom',
        className: 'btn-chamar-garcom',
        type: 'button',
        onclick: chamar
    });
    document.body.append(botao);

    function desenhar(status) {
        const ativo = status in ROTULOS;
        botao.textContent = ativo ? ROTULOS[status] : 'Chamar garçom';
        botao.disabled = ativo;
        botao.classList.toggle('is-chamado', status === 'aberto');
        botao.classList.toggle('is-caminho', status === 'em_atendimento');
    }

    function encerrar() {
        id = null;
        sessionStorage.removeItem(CHAVE);
        clearInterval(cronometro);
        cronometro = null;
        desenhar(null);
    }

    async function atualizar() {
        if (!id) return;
        let r = null;
        try {
            r = await fetch(
                `${API_PRODUCAO}/api/chamados/${id}?mesa=${MESA}&k=${encodeURIComponent(CHAVE_MESA)}&d=${encodeURIComponent(DISPOSITIVO_ID)}`,
                { headers: headersComRestaurante }
            );
        } catch (e) {
            return;
        }
        if (r.status === 404) return encerrar();
        const { chamado } = await r.json().catch(() => ({}));
        if (!chamado) return;
        if (chamado.status === 'atendido' || chamado.status === 'descartado') {
            encerrar();
            toast(chamado.status === 'atendido' ? 'Atendimento concluído' : 'Chamado encerrado');
        } else {
            desenhar(chamado.status);
        }
    }

    function iniciar() {
        if (!cronometro) cronometro = setInterval(atualizar, 5000);
    }

    async function chamar() {
        botao.disabled = true;
        try {
            const r = await fetch(`${API_PRODUCAO}/api/chamados`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...headersComRestaurante
                },
                body: JSON.stringify({
                    mesa: MESA,
                    k: CHAVE_MESA,
                    dispositivoId: DISPOSITIVO_ID
                }),
            });
            const dados = await r.json().catch(() => ({}));
            if (!r.ok) {
                botao.disabled = false;
                await avisar(dados.message || 'Não foi possível chamar o garçom.', { titulo: 'Erro', tipo: 'erro' });
                return;
            }
            id = dados.chamado.id;
            sessionStorage.setItem(CHAVE, String(id));
            desenhar(dados.chamado.status);
            iniciar();
            toast('Garçom chamado. Já avisamos a equipe.');
        } catch (e) {
            botao.disabled = false;
            await avisar('Sem conexão com o servidor. Tente de novo.', { titulo: 'Erro', tipo: 'erro' });
        }
    }

    desenhar(null);
    if (id) {
        iniciar();
        atualizar();
    }
})();
