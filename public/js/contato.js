// Página de contato: mostra os canais cadastrados no painel. O que estiver em branco não aparece.
(async () => {
    const { el, api, formatarTelefone } = Loja;
    const area = document.getElementById('canais');
    if (!area) return;

    const soNumeros = (v) => String(v || '').replace(/\D/g, '');

    function cartao(rotulo, titulo, acao) {
        return el('article', { class: 'cartao-servico' },
            el('span', { class: 'etiqueta', text: rotulo }),
            el('h3', { text: titulo }),
            acao || null
        );
    }

    try {
        const c = await api('/api/contato');
        const cartoes = [];

        const tel = soNumeros(c.telefone);
        if (tel) cartoes.push(cartao('Telefone', formatarTelefone(tel),
            el('a', { class: 'btn btn-secundario btn-pequeno', href: `tel:+55${tel}`, text: 'Ligar' })));

        const zap = soNumeros(c.whatsapp);
        if (zap) cartoes.push(cartao('WhatsApp', formatarTelefone(zap),
            el('a', { class: 'btn btn-pequeno', href: `https://wa.me/55${zap}`, target: '_blank', rel: 'noopener', text: 'Conversar no WhatsApp' })));

        if (c.email) cartoes.push(cartao('E-mail', c.email,
            el('a', { class: 'btn btn-secundario btn-pequeno', href: `mailto:${c.email}`, text: 'Enviar e-mail' })));

        if (c.instagram) cartoes.push(cartao('Instagram', `@${c.instagram}`,
            el('a', { class: 'btn btn-secundario btn-pequeno', href: `https://www.instagram.com/${encodeURIComponent(c.instagram)}/`, target: '_blank', rel: 'noopener', text: 'Ver perfil' })));

        if (c.horario) cartoes.push(cartao('Horário de atendimento', c.horario));
        if (c.local) cartoes.push(cartao('Local', c.local));

        if (cartoes.length) {
            area.replaceChildren(...cartoes);
            area.hidden = false;
        }
    } catch { /* se falhar, a página continua só com o texto */ }
})();
