// Página Serviços: os itens vêm do painel admin (Admin > Serviços).
(async () => {
    const { el, api } = Loja;
    const area = document.getElementById('servicos');
    try {
        const servicos = await api('/api/servicos');
        if (!servicos.length) {
            area.replaceChildren(el('p', { class: 'aviso', text: 'Os serviços serão divulgados em breve.' }));
            return;
        }
        area.replaceChildren(...servicos.map((s) =>
            el('article', { class: 'cartao-servico' },
                el('span', { class: 'icone-servico', 'aria-hidden': 'true', text: s.icone || '✨' }),
                el('h2', { text: s.titulo }),
                el('p', { text: s.descricao }))));
    } catch {
        area.replaceChildren(el('p', { class: 'aviso aviso-erro', text: 'Não foi possível carregar os serviços. Recarregue a página.' }));
    }
})();
