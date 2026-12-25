
document.addEventListener('DOMContentLoaded', () => {
    const h1 = document.querySelector('.hero-conteudo h1');
    if (!h1) return;

    const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#@%&*+=';
    // Pega apenas os trechos de texto fora do <span> "pratos em 3D"
    const nosTexto = Array.from(h1.childNodes).filter(
        no => no.textContent.trim().length > 0
    );

    const textosOriginais = nosTexto.map(no => no.textContent);
    const totalLetras = textosOriginais.reduce((acc, txt) => acc + txt.length, 0);
    let progresso = 0;

    const intervalo = setInterval(() => {
        let contadorGlobal = 0;

        nosTexto.forEach((no, idx) => {
            const original = textosOriginais[idx];
            let resultado = '';

            for (let i = 0; i < original.length; i++) {
                const char = original[i];
                if (char === ' ' || char === '\n') {
                    resultado += char;
                } else if (contadorGlobal < progresso) {
                    resultado += char; // Letra já revelada
                } else {
                    // Caractere codificado embaralhado
                    resultado += caracteres[Math.floor(Math.random() * caracteres.length)];
                }
                contadorGlobal++;
            }
            no.textContent = resultado;
        });

        progresso += 1.2; // Velocidade da revelação

        if (progresso > totalLetras) {
            nosTexto.forEach((no, idx) => { no.textContent = textosOriginais[idx]; });
            clearInterval(intervalo);
        }
    }, 30);
});

