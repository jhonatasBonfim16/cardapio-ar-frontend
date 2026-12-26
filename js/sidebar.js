// sidebar.js — Barra lateral global minimalista e translúcida
(() => {
  // Evita duplicar caso o script seja carregado duas vezes
  if (document.getElementById('sidebar-global')) return;

  // 1. Injeta o CSS automaticamente
  const estilo = document.createElement('style');
  estilo.textContent = `
    :root {
      --sb-largura: 52px;
      --sb-destaque: #f97316; /* Laranja padrão do projeto */
    }

    body {
      padding-left: var(--sb-largura);
      transition: padding-left 0.2s ease;
    }

    .sidebar-global {
      position: fixed;
      top: 0;
      left: 0;
      width: var(--sb-largura);
      height: 100vh;
      z-index: 950;
      background: rgba(12, 12, 15, 0.25);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-right: 1px solid rgba(255, 255, 255, 0.05);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 16px 0;
      transition: background 0.3s ease, border-color 0.3s ease;
    }

    .sidebar-global:hover {
      background: rgba(12, 12, 15, 0.75);
      border-right-color: rgba(255, 255, 255, 0.12);
    }

    .sb-grupo {
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: center;
      width: 100%;
    }

    .sb-link {
      position: relative;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.4);
      text-decoration: none;
      background: transparent;
      border: none;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .sb-link:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.08);
    }

    .sb-link.ativo {
      color: var(--sb-destaque);
      background: rgba(249, 115, 22, 0.12);
    }

    /* Tooltip discreto que aparece só ao passar o mouse */
    .sb-link::after {
      content: attr(data-label);
      position: absolute;
      left: 48px;
      background: rgba(18, 18, 22, 0.92);
      color: #fff;
      font-size: 12px;
      font-weight: 500;
      padding: 5px 10px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transform: translateX(-4px);
      transition: opacity 0.15s ease, transform 0.15s ease;
    }

    .sb-link:hover::after {
      opacity: 1;
      transform: translateX(0);
    }

    /* No celular: mantém lateral super fina (44px) e esconde tooltips */
    @media (max-width: 600px) {
      :root { --sb-largura: 44px; }
      .sb-link { width: 32px; height: 32px; }
      .sb-link::after { display: none; }
    }
  `;
  document.head.appendChild(estilo);

  // 2. Defina aqui os links globais do site
  const linksTopo = [
    { href: 'index.html', label: 'Início', icone: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' },
    { href: 'cardapio.html', label: 'Cardápio', icone: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' },
    { href: 'precos.html', label: 'Planos', icone: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' }
  ];

  const linksBase = [
    { href: 'entrar.html', label: 'Entrar / Conta', icone: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' }
  ];

  const paginaAtual = window.location.pathname.split('/').pop() || 'index.html';

  function criarGrupo(lista) {
    const div = document.createElement('div');
    div.className = 'sb-grupo';
    lista.forEach(item => {
      const a = document.createElement('a');
      a.href = item.href;
      a.className = 'sb-link' + (paginaAtual === item.href ? ' ativo' : '');
      a.setAttribute('data-label', item.label);
      a.setAttribute('aria-label', item.label);
      a.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${item.icone}</svg>`;
      div.appendChild(a);
    });
    return div;
  }

  // 3. Monta e insere na página
  const aside = document.createElement('aside');
  aside.id = 'sidebar-global';
  aside.className = 'sidebar-global';
  aside.append(criarGrupo(linksTopo), criarGrupo(linksBase));
  document.body.prepend(aside);
})();
