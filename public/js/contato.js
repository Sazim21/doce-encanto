// Página Contato: telefone, WhatsApp, e-mail etc. vêm do painel admin (Admin > Contato).
(async () => {
    const { el, api, telefone } = Loja;
    const area = document.getElementById('contatos');
    if (!area) return;

    const cartao = (icone, rotulo, conteudo) =>
        el('div', { class: 'cartao-contato' },
            el('span', { class: 'icone-servico', 'aria-hidden': 'true', text: icone }),
            el('div', {}, el('strong', { text: rotulo }), el('div', { class: 'valor-contato' }, conteudo)));

    try {
        const c = await api('/api/contato');
        const cartoes = [];
        if (c.telefone) cartoes.push(cartao('📞', 'Telefone', el('a', { href: `tel:+55${c.telefone}`, text: telefone(c.telefone) })));
        if (c.whatsapp) cartoes.push(cartao('💬', 'WhatsApp', el('a', { href: `https://wa.me/55${c.whatsapp}`, target: '_blank', rel: 'noopener', text: telefone(c.whatsapp) })));
        if (c.email) cartoes.push(cartao('✉️', 'E-mail', el('a', { href: `mailto:${c.email}`, text: c.email })));
        if (c.endereco) cartoes.push(cartao('📍', 'Endereço', c.endereco));
        if (c.horario) cartoes.push(cartao('🕘', 'Horário', c.horario));
        for (const x of c.extras || []) {
            const link = /^https:\/\/\S+$/.test(x.valor);
            cartoes.push(cartao('🔗', x.rotulo, link ? el('a', { href: x.valor, target: '_blank', rel: 'noopener', text: x.valor }) : x.valor));
        }
        area.replaceChildren(...(cartoes.length ? cartoes : [el('p', { class: 'aviso', text: 'As informações de contato serão divulgadas em breve.' })]));
    } catch {
        area.replaceChildren(el('p', { class: 'aviso aviso-erro', text: 'Não foi possível carregar as informações de contato.' }));
    }
})();
