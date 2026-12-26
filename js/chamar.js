// chamar.js — botão "Chamar garçom" (com modo de simulação para testes visuais).
// Carregue depois do avisos.js. Depende de config.js (MODO_MESA, MESA, CHAVE_MESA, DISPOSITIVO_ID).
(() => {
    if (!MODO_MESA) return;

    const SIMULAR_CHAMADO = true; // mude para false quando a API /api/chamados existir
    const CHAVE = `chamado_${RESTAURANTE}_${MESA}`;
    const ROTULOS = { aberto: 'Garçom chamado… aguarde', em_atendimento: 'Garçom a caminho' };
    let id = Number(sessionStorage.getItem(CHAVE)) || null;
    let cronometro = null;
    let simulacaoEtapa = 0;
    let timersSimulacao = [];

    const botao = Object.assign(document.createElement('button'), {
        id: 'btn-chamar-garcom',
        className: 'btn-chamar-garcom',
        type: 'button',
        onclick: chamar,
    });
    document.body.append(botao);

    function limparSimulacao() {
        timersSimulacao.forEach((t) => clearTimeout(t));
        timersSimulacao = [];
        simulacaoEtapa = 0;
    }

    function desenhar(status) {
        const ativo = status in ROTULOS;
        botao.textContent = ativo ? ROTULOS[status] : 'Chamar garçom';
        botao.disabled = ativo;
        botao.classList.toggle('is-chamado', status === 'aberto');
        botao.classList.toggle('is-caminho', status === 'em_atendimento');
    }

    function encerrar() {
        limparSimulacao();
        id = null;
        sessionStorage.removeItem(CHAVE);
        clearInterval(cronometro);
        cronometro = null;
        desenhar(null);
    }

    function simularCiclo() {
        limparSimulacao();
        clearInterval(cronometro);
        cronometro = null;
        simulacaoEtapa = 1;
        desenhar('aberto');
        toast('Garçom chamado (simulação).');

        timersSimulacao.push(setTimeout(() => {
            if (!id) return;
            simulacaoEtapa = 2;
            desenhar('em_atendimento');
            toast('Garçom a caminho (simulação).');
        }, 3000));

        timersSimulacao.push(setTimeout(() => {
            if (!id) return;
            encerrar();
            toast('Atendimento concluído (simulação).');
        }, 7000));
    }

    async function atualizar() {
        if (!id) return;
        if (SIMULAR_CHAMADO) {
            if (simulacaoEtapa === 1) desenhar('aberto');
            else if (simulacaoEtapa === 2) desenhar('em_atendimento');
            return;
        }
        let r = null;
        try {
            r = await fetch(
                `${API_PRODUCAO}/api/chamados/${id}?mesa=${MESA}&k=${encodeURIComponent(CHAVE_MESA)}&d=${encodeURIComponent(DISPOSITIVO_ID)}`,
                { headers: CABECALHOS_API },
            );
        } catch (e) { return; } // sem rede: mantém a tela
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

        if (SIMULAR_CHAMADO) {
            id = Date.now();
            sessionStorage.setItem(CHAVE, String(id));
            simularCiclo();
            return;
        }

        try {
            const r = await fetch(`${API_PRODUCAO}/api/chamados`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...CABECALHOS_API },
                body: JSON.stringify({ mesa: MESA, k: CHAVE_MESA, dispositivoId: DISPOSITIVO_ID }),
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
        if (SIMULAR_CHAMADO) simularCiclo();
        else { iniciar(); atualizar(); }
    }
})();