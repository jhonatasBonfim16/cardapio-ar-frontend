// avisos.js — janelas de aviso dentro da página (no lugar de alert e confirm) e mensagens rápidas.
//   await avisar('texto', { titulo, tipo: 'info' | 'ok' | 'erro' })          -> resolve quando a pessoa clica em Ok
//   await confirmar('texto', { titulo, sim, nao })                           -> true se clicou em "sim"
//   toast('texto')                                                           -> mensagem curta que some sozinha
// Carregue antes do carrinho.js.
(() => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/css/avisos.css' }));
    const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };

    function janela(titulo, texto, botoes, tipo) {
        return new Promise((resolver) => {
            const d = el('dialog', { className: `aviso aviso-${tipo}` });
            const terminar = (valor) => { try { d.close(); } catch (e) { /* já fechada */ } d.remove(); resolver(valor); };
            d.append(
                el('h3', { textContent: titulo }),
                el('p', { textContent: texto }),
                el('div', { className: 'aviso-botoes' }, ...botoes.map(([rotulo, valor, principal]) => el('button', {
                    type: 'button', className: principal ? 'aviso-primario' : 'aviso-secundario', textContent: rotulo, onclick: () => terminar(valor),
                }))));
            d.addEventListener('cancel', (e) => { e.preventDefault(); terminar(false); }); // tecla Esc
            document.body.append(d);
            try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
        });
    }

    window.avisar = (texto, { titulo = 'Aviso', tipo = 'info' } = {}) => janela(titulo, texto, [['Ok', true, true]], tipo);
    window.confirmar = (texto, { titulo = 'Confirmar', sim = 'Sim', nao = 'Não' } = {}) =>
        janela(titulo, texto, [[nao, false, false], [sim, true, true]], 'info');
    window.toast = (texto) => {
        const t = el('div', { className: 'toast', textContent: texto });
        t.setAttribute('role', 'status');
        document.body.append(t);
        setTimeout(() => t.remove(), 2500);
    };
})();