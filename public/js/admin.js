// Scripts do painel admin (cada página usa só a sua parte).
(() => {
    const { el, api, enviar, brl } = Loja;
    const STATUS = { novo: 'Novo', confirmado: 'Confirmado', pronto: 'Pronto', retirado: 'Retirado', cancelado: 'Cancelado' };
    const PAGAMENTO = { dinheiro: 'Dinheiro', pix: 'Pix' };
    const dataBR = (ymd) => ymd.split('-').reverse().join('/');

    async function exigirSessao() {
        try { await api('/api/admin/sessao'); }
        catch (e) { if (e.status === 401) { location.href = '/admin/login.html'; await new Promise(() => {}); } else throw e; }
        document.querySelector('[data-sair]')?.addEventListener('click', async (ev) => {
            ev.preventDefault();
            await fetch('/api/admin/logout', { method: 'POST' });
            location.href = '/admin/login.html';
        });
    }

    function mostrarMsg(texto) {
        const m = document.getElementById('msg');
        if (!m) return;
        m.textContent = texto || '';
        m.hidden = !texto;
    }

    // ---------- Login ----------
    async function login() {
        const f = document.getElementById('form-login');
        // Quem já está logado vai direto para o painel
        try { await api('/api/admin/sessao'); location.href = '/admin/dashboard.html'; return; } catch { /* não logado: segue */ }
        document.getElementById('mostrar-senha').addEventListener('change', (e) => {
            f.senha.type = e.target.checked ? 'text' : 'password';
        });
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg('');
            try {
                await enviar('/api/admin/login', { senha: f.senha.value });
                location.href = '/admin/dashboard.html';
            } catch (erro) { mostrarMsg(erro.message); }
        });
    }

    // ---------- Resumo ----------
    async function dashboard() {
        await exigirSessao();
        const r = await api('/api/admin/resumo');
        const cartao = (titulo, valor) => el('div', { class: 'cartao-numero' }, el('strong', { text: String(valor) }), el('span', { text: titulo }));
        document.getElementById('cartoes').replaceChildren(
            cartao('Pedidos no total', r.totalPedidos),
            ...Object.entries(STATUS).map(([k, nome]) => cartao(nome, r.porStatus[k])),
            cartao('Recebido (pagos)', brl(r.totalRecebidoCentavos))
        );
        const prod = document.getElementById('producao');
        prod.replaceChildren(...(r.producao.length
            ? r.producao.map((d) => el('div', { class: 'cartao-admin' },
                el('h3', { text: `Retirada em ${dataBR(d.data)} · ${d.pedidos} ${d.pedidos === 1 ? 'pedido' : 'pedidos'}` }),
                el('ul', { class: 'lista-resumo' }, d.itens.map((i) => el('li', { text: `${i.qtd}× ${i.nome}` })))))
            : [el('p', { class: 'aviso', text: 'Nenhum pedido pendente.' })]));
    }

    // ---------- Pedidos ----------
    async function pedidos() {
        await exigirSessao();
        const lista = document.getElementById('lista-pedidos');
        const fStatus = document.getElementById('filtro-status');
        const fData = document.getElementById('filtro-data');

        // Janela de confirmação antes de excluir
        function confirmarExclusao(p) {
            return new Promise((resolve) => {
                const d = document.getElementById('dialogo-excluir');
                document.getElementById('dialogo-texto').textContent =
                    `Excluir o pedido ${p.numero} de ${p.cliente.nome}? Esta ação não pode ser desfeita.`;
                d.returnValue = '';
                d.addEventListener('close', () => resolve(d.returnValue === 'excluir'), { once: true });
                d.showModal();
            });
        }

        function cartaoPedido(p) {
            const tel = p.cliente.telefone;
            const selecao = el('select', { 'aria-label': `Status do pedido ${p.numero}` },
                Object.entries(STATUS).map(([v, nome]) => el('option', { value: v, text: nome, selected: v === p.status })));
            const pago = el('input', { type: 'checkbox', checked: p.pago });

            async function salvar(corpo) {
                mostrarMsg('');
                try { await enviar(`/api/admin/pedidos/${p.id}`, corpo, 'PATCH'); await carregar(); }
                catch (erro) { mostrarMsg(erro.message); }
            }
            selecao.addEventListener('change', () => salvar({ status: selecao.value }));
            pago.addEventListener('change', () => salvar({ pago: pago.checked }));

            return el('article', { class: `cartao-admin status-${p.status}` },
                el('div', { class: 'topo-pedido' },
                    el('h3', { text: `${p.numero} · ${p.cliente.nome}` }),
                    el('strong', { text: brl(p.totalCentavos) })),
                el('p', {}, `${p.cliente.turma} · `,
                    el('a', { href: `https://wa.me/55${tel}`, target: '_blank', rel: 'noopener', text: tel })),
                el('ul', { class: 'lista-resumo' }, p.itens.map((i) => el('li', { text: `${i.qtd}× ${i.nome}` }))),
                p.observacoes ? el('p', { class: 'obs', text: `Obs.: ${p.observacoes}` }) : null,
                el('p', { text: `Retirada: ${dataBR(p.retirada.data)} · Pagamento: ${PAGAMENTO[p.pagamento]}` }),
                el('div', { class: 'acoes' },
                    el('label', {}, 'Status ', selecao),
                    el('label', { class: 'opcao' }, pago, ' Pago'),
                    el('button', {
                        type: 'button', class: 'btn btn-perigo btn-pequeno', text: 'Excluir',
                        'aria-label': `Excluir o pedido ${p.numero}`,
                        onclick: async () => {
                            if (!(await confirmarExclusao(p))) return;
                            mostrarMsg('');
                            try { await api(`/api/admin/pedidos/${p.id}`, { method: 'DELETE' }); await carregar(); }
                            catch (erro) { mostrarMsg(erro.message); }
                        }
                    })));
        }

        async function carregar() {
            const params = new URLSearchParams();
            if (fStatus.value) params.set('status', fStatus.value);
            if (fData.value) params.set('retirada', fData.value);
            try {
                const dados = await api('/api/admin/pedidos?' + params);
                lista.replaceChildren(...(dados.length ? dados.map(cartaoPedido) : [el('p', { class: 'aviso', text: 'Nenhum pedido encontrado.' })]));
            } catch (e) { if (e.status === 401) location.href = '/admin/login.html'; else mostrarMsg(e.message); }
        }

        fStatus.addEventListener('change', carregar);
        fData.addEventListener('change', carregar);
        document.getElementById('atualizar').addEventListener('click', carregar);
        setInterval(() => { if (!document.hidden) carregar(); }, 60000);
        carregar();
    }

    // ---------- Produtos ----------
    async function produtos() {
        await exigirSessao();
        const f = document.getElementById('form-produto');
        const lista = document.getElementById('lista-produtos');
        const cancelar = document.getElementById('cancelar');
        const paraCentavos = (t) => Math.round(parseFloat(String(t).replace(/\./g, '').replace(',', '.')) * 100);

        function limparForm() {
            f.reset();
            f.produtoId.value = '';
            f.ativo.checked = true;
            document.getElementById('titulo-form').textContent = 'Novo produto';
            cancelar.hidden = true;
            mostrarMsg('');
        }

        function editar(p) {
            f.produtoId.value = p.id;
            f.nome.value = p.nome;
            f.descricao.value = p.descricao;
            f.preco.value = (p.precoCentavos / 100).toFixed(2).replace('.', ',');
            f.categoria.value = p.categoria;
            f.imagem.value = p.imagem;
            f.ativo.checked = p.ativo;
            document.getElementById('titulo-form').textContent = `Editando: ${p.nome}`;
            cancelar.hidden = false;
            f.scrollIntoView({ behavior: 'smooth' });
        }

        async function carregar() {
            const dados = await api('/api/admin/produtos');
            lista.replaceChildren(...dados.map((p) => el('div', { class: `cartao-admin linha-produto${p.ativo ? '' : ' inativo'}` },
                el('img', { src: p.imagem, alt: '', width: 64, height: 48, onerror: (ev) => { ev.target.src = Loja.semFoto; } }),
                el('div', {}, el('strong', { text: p.nome }), el('div', { text: `${brl(p.precoCentavos)} · ${p.categoria}${p.ativo ? '' : ' · oculto'}` })),
                el('button', { class: 'btn btn-secundario btn-pequeno', type: 'button', text: 'Editar', onclick: () => editar(p) }))));
        }

        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg('');
            const preco = paraCentavos(f.preco.value);
            if (!Number.isInteger(preco)) return mostrarMsg('Informe o preço, por exemplo 7,50.');
            const corpo = {
                nome: f.nome.value, descricao: f.descricao.value, precoCentavos: preco,
                categoria: f.categoria.value, imagem: f.imagem.value, ativo: f.ativo.checked
            };
            try {
                if (f.produtoId.value) await enviar(`/api/admin/produtos/${encodeURIComponent(f.produtoId.value)}`, corpo, 'PUT');
                else await enviar('/api/admin/produtos', corpo);
                limparForm();
                await carregar();
            } catch (erro) { mostrarMsg(erro.message); }
        });
        cancelar.addEventListener('click', limparForm);
        carregar();
    }

    const paginas = { login, dashboard, pedidos, produtos };
    const atual = paginas[document.body.dataset.pagina];
    if (atual) Promise.resolve().then(atual).catch((e) => { console.error(e); mostrarMsg(e.message); });
})();
