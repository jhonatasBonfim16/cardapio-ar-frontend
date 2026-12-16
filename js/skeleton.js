function renderizarSkeletons(quantidade = 6) {
    const container = document.getElementById('lista-cardapio');
    if (!container) return;

    let htmlSkeletons = '';

    for (let i = 0; i < quantidade; i++) {
        htmlSkeletons += `
            <div class="card skeleton-card">
                <div class="skeleton skeleton-viewport"></div>
                <div class="card-detalhes">
                    <div class="card-header" style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div style="width: 100%;">
                            <div class="skeleton skeleton-titulo"></div>
                            <div class="skeleton skeleton-linha"></div>
                            <div class="skeleton skeleton-linha curta"></div>
                        </div>
                        <div class="skeleton skeleton-preco"></div>
                    </div>
                    <div class="skeleton skeleton-botao"></div>
                </div>
            </div>
        `;
    }

    container.innerHTML = htmlSkeletons;
}