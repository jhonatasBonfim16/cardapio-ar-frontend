// chamar.js — botão "Chamar garçom" (só aparece quando o cliente entrou pelo QR da mesa).
// Carregue depois do avisos.js. Depende de config.js (MODO_MESA, MESA, CHAVE_MESA, DISPOSITIVO_ID).
(() => {
    if (!MODO_MESA) return;

    const slugRestaurante = (
        (typeof RESTAURANTE !== 'undefined' && RESTAURANTE) ||
        new URLSearchParams(location.search).get('r') ||
        ''
    ).trim().toLowerCase();

    const baseHeaders = typeof CABECALHOS_API === 'object' && CABECALHOS_API ? CABECALHOS_API : {};
    const headersComRestaurante = {
        ...baseHeaders,
        ...(slugRestaurante ? { 'X-Restaurante': slugRestaurante } : {}),
    };

    const CHAVE = `chamado_${slugRestaurante || 'padrao'}_${MESA}`;
    const ROTULOS = { aberto: 'Garçom chamado… aguarde', em_atendimento: 'Garçom a caminho' };
    let id = Number(sessionStorage.getItem(CHAVE)) || null;
    let cronometro = null;
    let atualizando = false;

    const botao = Object.assign(document.createElement('button'), {
        id: 'btn-chamar-garcom',
        className: 'btn-chamar-garcom',
        type: 'button',
        onclick: chamar,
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
        try { sessionStorage.removeItem(CHAVE); } catch {}
        clearInterval(cronometro);
        cronometro = null;
        desenhar(null);
    }

    async function atualizar() {
        if (!id || atualizando) return;
        atualizando = true;
        try {
            const url = `${API_PRODUCAO}/api/chamados/${encodeURIComponent(id)}?mesa=${encodeURIComponent(MESA)}&k=${encodeURIComponent(CHAVE_MESA)}&d=${encodeURIComponent(DISPOSITIVO_ID)}`;
            const r = await fetch(url, {
                credentials: 'include',
                cache: 'no-store',
                headers: headersComRestaurante,
            });
            if (r.status === 404) return encerrar();
            const { chamado } = await r.json().catch(() => ({}));
            if (!chamado) return;
            if (chamado.status === 'atendido' || chamado.status === 'descartado') {
                encerrar();
                toast(chamado.status === 'atendido' ? 'Atendimento concluído' : 'Chamado encerrado');
            } else {
                desenhar(chamado.status);
            }
        } catch {}
        finally {
            atualizando = false;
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
                credentials: 'include',
                cache: 'no-store',
                headers: {
                    'Content-Type': 'application/json',
                    ...headersComRestaurante,
                },
                body: JSON.stringify({
                    mesa: MESA,
                    k: CHAVE_MESA,
                    dispositivoId: DISPOSITIVO_ID,
                }),
            });
            const dados = await r.json().catch(() => ({}));
            if (!r.ok) {
                botao.disabled = false;
                await avisar(dados.message || 'Não foi possível chamar o garçom.', { titulo: 'Erro', tipo: 'erro' });
                return;
            }
            id = dados.chamado.id;
            try { sessionStorage.setItem(CHAVE, String(id)); } catch {}
            desenhar(dados.chamado.status);
            iniciar();
            toast('Garçom chamado. Já avisamos a equipe.');
        } catch {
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