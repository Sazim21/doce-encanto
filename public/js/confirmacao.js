// Mostra o resumo do pedido que acabou de ser enviado.
(() => {
    const { el, brl } = Loja;
    const area = document.getElementById('confirmacao');
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem('ultimoPedido')); } catch { /* sem dados */ }

    if (!p || !p.numero) {
        area.replaceChildren(
            el('h1', { class: 'titulo-pagina', text: 'Nenhum pedido por aqui' }),
            el('p', { text: 'Se você acabou de fazer uma encomenda, guarde o número que apareceu na confirmação.' }),
            el('a', { class: 'btn', href: '/cardapio.html', text: 'Ver o cardápio' })
        );
        return;
    }

    const data = p.retirada.data.split('-').reverse().join('/');
    const pagamento = p.pagamento === 'pix'
        ? 'Pix, feito na hora da retirada'
        : 'Dinheiro, pago na hora da retirada';

    area.replaceChildren(
        el('h1', { class: 'titulo-pagina', text: 'Encomenda recebida! 🎉' }),
        el('p', { text: 'Guarde o número do seu pedido:' }),
        el('p', { class: 'numero-pedido', text: p.numero }),
        el('ul', { class: 'lista-resumo' }, p.itens.map((i) =>
            el('li', { text: `${i.qtd}× ${i.nome} — ${brl(i.precoCentavos * i.qtd)}` }))),
        el('p', { class: 'resumo-total' }, 'Total: ', el('strong', { text: brl(p.totalCentavos) })),
        el('div', { class: 'aviso' },
            el('p', {}, el('strong', { text: 'Retirada: ' }), `${data}, das ${p.retirada.inicio} às ${p.retirada.fim}`),
            el('p', {}, el('strong', { text: 'Local: ' }), p.retirada.local),
            el('p', {}, el('strong', { text: 'Pagamento: ' }), pagamento)
        ),
        el('p', { text: 'Apresente o número do pedido na retirada. Vamos entrar em contato pelo telefone informado se algo mudar.' }),
        el('a', { class: 'btn', href: '/index.html', text: 'Voltar ao início' })
    );
})();
