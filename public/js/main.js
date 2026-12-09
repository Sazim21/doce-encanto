// Funções comuns a todas as páginas.
const Loja = {
    brl(centavos) {
        return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    },

    // Cria elementos sem usar innerHTML (evita injetar código vindo de dados).
    el(tag, props = {}, ...filhos) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(props)) {
            if (v === undefined || v === null || v === false) continue;
            if (k === 'class') e.className = v;
            else if (k === 'text') e.textContent = v;
            else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else e.setAttribute(k, v === true ? '' : v);
        }
        for (const f of filhos.flat()) if (f !== null && f !== undefined) e.append(f);
        return e;
    },

    async api(url, opcoes) {
        const r = await fetch(url, opcoes);
        let dados = null;
        try { dados = await r.json(); } catch { /* resposta sem JSON */ }
        if (!r.ok) {
            const erro = new Error((dados && dados.erro) || 'Algo deu errado. Tente de novo.');
            erro.status = r.status;
            throw erro;
        }
        return dados;
    },

    enviar(url, corpo, metodo = 'POST') {
        return Loja.api(url, {
            method: metodo,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo)
        });
    },

    // 11912345678 -> (11) 91234-5678
    formatarTelefone(digitos) {
        const n = String(digitos || '').replace(/\D/g, '');
        if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
        if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
        return n;
    },

    semFoto: '/images/produtos/sem-foto.svg'
};

// Mostra a próxima data de retirada onde houver [data-info-retirada]
document.addEventListener('DOMContentLoaded', async () => {
    const alvos = document.querySelectorAll('[data-info-retirada]');
    if (!alvos.length) return;
    try {
        const r = await Loja.api('/api/retiradas');
        const o = r.opcoes[0];
        const texto = o
            ? `Próxima retirada: ${o.rotulo}, das ${o.inicio} às ${o.fim} · ${r.local}`
            : 'As encomendas estão fechadas no momento. Volte em breve!';
        alvos.forEach((a) => { a.textContent = texto; });
    } catch { /* se falhar, simplesmente não mostra */ }
});
