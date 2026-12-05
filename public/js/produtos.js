// Página do cardápio: busca os produtos na API e desenha os cartões.
(async () => {
    const { el, api, brl, semFoto } = Loja;
    const area = document.getElementById('produtos');

    function cartao(p) {
        const botao = el('button', { class: 'btn btn-pequeno', type: 'button', text: 'Adicionar' });
        botao.addEventListener('click', () => {
            Carrinho.adicionar(p.id);
            botao.textContent = 'Adicionado ✓';
            setTimeout(() => { botao.textContent = 'Adicionar'; }, 1200);
        });

        const foto = el('img', { src: p.imagem, alt: p.nome, loading: 'lazy', width: 400, height: 300 });
        foto.addEventListener('error', () => { foto.src = semFoto; }, { once: true });

        return el('article', { class: 'cartao-produto' },
            foto,
            el('div', { class: 'cartao-corpo' },
                el('h3', { text: p.nome }),
                el('p', { class: 'descricao', text: p.descricao }),
                el('div', { class: 'cartao-rodape' }, el('span', { class: 'preco', text: brl(p.precoCentavos) }), botao)
            )
        );
    }

    async function carregar() {
        area.replaceChildren(el('p', { class: 'aviso', text: 'Carregando o cardápio...' }));
        try {
            const produtos = await api('/api/produtos');
            if (!produtos.length) {
                area.replaceChildren(el('p', { class: 'aviso', text: 'O cardápio está sendo atualizado. Volte em breve!' }));
                return;
            }
            const categorias = [...new Set(produtos.map((p) => p.categoria))];
            area.replaceChildren(...categorias.map((c) =>
                el('section', {},
                    el('h2', { class: 'titulo-secao', text: c }),
                    el('div', { class: 'grade-produtos' }, produtos.filter((p) => p.categoria === c).map(cartao))
                )));
        } catch (e) {
            area.replaceChildren(
                el('p', { class: 'aviso aviso-erro', text: 'Não foi possível carregar o cardápio. ' }),
                el('button', { class: 'btn btn-secundario btn-pequeno', type: 'button', text: 'Tentar de novo', onclick: carregar })
            );
        }
    }
    carregar();
})();
