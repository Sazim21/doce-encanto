// Página do carrinho: mostra os itens, confere o total e envia o pedido.
(async () => {
    const { el, api, enviar, brl } = Loja;
    const vazio = document.getElementById('carrinho-vazio');
    const conteudo = document.getElementById('carrinho-conteudo');
    const linhas = document.getElementById('linhas');
    const totalEl = document.getElementById('total');
    const form = document.getElementById('form-pedido');
    const msg = document.getElementById('msg-erro');
    const botao = document.getElementById('botao-enviar');

    let catalogo = [];
    let temRetirada = false;

    function mostrarErro(texto) { msg.textContent = texto; msg.hidden = !texto; }

    function desenhar() {
        const carrinho = Carrinho.ler();
        // tira do carrinho produtos que saíram do cardápio (só se o cardápio carregou)
        if (catalogo.length) {
            const sumiu = Object.keys(carrinho).filter((id) => !catalogo.some((p) => p.id === id));
            if (sumiu.length) { sumiu.forEach((id) => delete carrinho[id]); Carrinho.salvar(carrinho); return; }
        }
        const itens = catalogo.filter((p) => carrinho[p.id]);
        vazio.hidden = itens.length > 0;
        conteudo.hidden = itens.length === 0;

        linhas.replaceChildren(...itens.map((p) => {
            const qtd = carrinho[p.id];
            const foto = el('img', { src: p.imagem, alt: '', width: 64, height: 48 });
            foto.addEventListener('error', () => { foto.src = Loja.semFoto; }, { once: true });
            return el('div', { class: 'linha-carrinho' },
                foto,
                el('div', {},
                    el('strong', { text: p.nome }),
                    el('div', { class: 'preco-unitario', text: `${brl(p.precoCentavos)} cada` })
                ),
                el('div', { class: 'controle-qtd' },
                    el('button', { type: 'button', 'aria-label': `Diminuir ${p.nome}`, text: '−', onclick: () => Carrinho.definir(p.id, qtd - 1) }),
                    el('span', { 'aria-live': 'polite', text: String(qtd) }),
                    el('button', { type: 'button', 'aria-label': `Aumentar ${p.nome}`, text: '+', onclick: () => Carrinho.definir(p.id, qtd + 1) }),
                    el('button', { type: 'button', class: 'remover', 'aria-label': `Remover ${p.nome}`, text: 'Remover', onclick: () => Carrinho.remover(p.id) })
                )
            );
        }));
        totalEl.textContent = brl(itens.reduce((s, p) => s + p.precoCentavos * carrinho[p.id], 0));
        botao.disabled = !temRetirada;
    }

    async function carregarRetiradas() {
        const select = form.retiradaData;
        try {
            const r = await api('/api/retiradas');
            temRetirada = r.opcoes.length > 0;
            if (!temRetirada) {
                select.replaceChildren(el('option', { value: '', text: 'Sem datas abertas no momento' }));
                mostrarErro('As encomendas estão fechadas no momento. Volte em breve!');
                return;
            }
            select.replaceChildren(...r.opcoes.map((o) =>
                el('option', { value: o.data, text: `${o.rotulo} · ${o.inicio} às ${o.fim} · ${o.local}` })));
        } catch {
            mostrarErro('Não foi possível carregar as datas de retirada. Recarregue a página.');
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        mostrarErro('');
        if (!form.reportValidity()) return;

        const itens = Object.entries(Carrinho.ler()).map(([id, qtd]) => ({ id, qtd }));
        botao.disabled = true;
        botao.textContent = 'Enviando...';
        try {
            const resposta = await enviar('/api/pedidos', {
                nome: form.nome.value,
                turma: form.turma.value,
                telefone: form.telefone.value,
                pagamento: form.pagamento.value,
                retiradaData: form.retiradaData.value,
                observacoes: form.observacoes.value,
                aceitePrivacidade: form.aceitePrivacidade.checked,
                site: form.site.value,
                itens
            });
            sessionStorage.setItem('ultimoPedido', JSON.stringify(resposta));
            Carrinho.limpar();
            location.href = '/pedido-confirmado.html';
        } catch (erro) {
            mostrarErro(erro.message);
            botao.disabled = false;
            botao.textContent = 'Enviar encomenda';
        }
    });

    document.addEventListener('carrinho:mudou', desenhar);
    try { catalogo = await api('/api/produtos'); } catch { mostrarErro('Não foi possível carregar os produtos. Recarregue a página.'); }
    await carregarRetiradas();
    desenhar();
})();
