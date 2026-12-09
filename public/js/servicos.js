// Página de serviços: busca os serviços na API (editados no painel) e desenha os cartões.
(async () => {
    const { el, api } = Loja;
    const area = document.getElementById('servicos');

    function cartao(s) {
        return el('article', { class: 'cartao-servico' },
            s.etiqueta ? el('span', { class: 'etiqueta', text: s.etiqueta }) : null,
            el('h3', { text: s.titulo }),
            el('p', { text: s.descricao })
        );
    }

    async function carregar() {
        try {
            const servicos = await api('/api/servicos');
            area.replaceChildren(...(servicos.length
                ? servicos.map(cartao)
                : [el('p', { class: 'aviso', text: 'Os serviços estão sendo atualizados. Volte em breve!' })]));
        } catch {
            area.replaceChildren(
                el('p', { class: 'aviso aviso-erro', text: 'Não foi possível carregar os serviços.' }),
                el('button', { class: 'btn btn-secundario btn-pequeno', type: 'button', text: 'Tentar de novo', onclick: carregar })
            );
        }
    }
    carregar();
})();
