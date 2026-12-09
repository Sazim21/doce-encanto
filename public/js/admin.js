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

    function mostrarOk(texto) {
        const m = document.getElementById('msg-ok');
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

    // ---------- Serviços ----------
    async function servicos() {
        await exigirSessao();
        const f = document.getElementById('form-servico');
        const lista = document.getElementById('lista-servicos');
        const cancelar = document.getElementById('cancelar');

        function limparForm() {
            f.reset();
            f.servicoId.value = '';
            f.ativo.checked = true;
            document.getElementById('titulo-form').textContent = 'Novo serviço';
            cancelar.hidden = true;
            mostrarMsg('');
        }

        function editar(s) {
            f.servicoId.value = s.id;
            f.etiqueta.value = s.etiqueta || '';
            f.titulo.value = s.titulo;
            f.descricao.value = s.descricao;
            f.ordem.value = s.ordem;
            f.ativo.checked = s.ativo;
            document.getElementById('titulo-form').textContent = `Editando: ${s.titulo}`;
            cancelar.hidden = false;
            mostrarMsg('');
            mostrarOk('');
            f.scrollIntoView({ behavior: 'smooth' });
        }

        function confirmarExclusao(s) {
            return new Promise((resolve) => {
                const d = document.getElementById('dialogo-excluir');
                document.getElementById('dialogo-texto').textContent =
                    `Excluir o serviço "${s.titulo}"? Ele deixa de aparecer no site e a ação não pode ser desfeita.`;
                d.returnValue = '';
                d.addEventListener('close', () => resolve(d.returnValue === 'excluir'), { once: true });
                d.showModal();
            });
        }

        async function carregar() {
            const dados = await api('/api/admin/servicos');
            lista.replaceChildren(...(dados.length
                ? dados.map((s) => el('div', { class: `cartao-admin linha-produto${s.ativo ? '' : ' inativo'}` },
                    el('div', {},
                        el('strong', { text: s.titulo }),
                        el('div', { text: `${s.etiqueta ? s.etiqueta + ' · ' : ''}ordem ${s.ordem}${s.ativo ? '' : ' · oculto'}` }),
                        el('div', { class: 'dica', text: s.descricao })),
                    el('button', { class: 'btn btn-secundario btn-pequeno', type: 'button', text: 'Editar', onclick: () => editar(s) }),
                    el('button', {
                        class: 'btn btn-perigo btn-pequeno', type: 'button', text: 'Excluir',
                        'aria-label': `Excluir o serviço ${s.titulo}`,
                        onclick: async () => {
                            if (!(await confirmarExclusao(s))) return;
                            mostrarMsg('');
                            try {
                                await api(`/api/admin/servicos/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
                                if (f.servicoId.value === s.id) limparForm();
                                mostrarOk('Serviço excluído.');
                                await carregar();
                            } catch (erro) { mostrarMsg(erro.message); }
                        }
                    })))
                : [el('p', { class: 'aviso', text: 'Nenhum serviço cadastrado. A página Serviços fica sem cartões até você criar um.' })]));
        }

        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg('');
            mostrarOk('');
            const textoOrdem = f.ordem.value.trim();
            const ordem = textoOrdem ? Number(textoOrdem) : null;
            if (ordem !== null && (!Number.isInteger(ordem) || ordem < 1 || ordem > 99)) {
                return mostrarMsg('A ordem deve ser um número inteiro de 1 a 99 (ou deixe em branco).');
            }
            const corpo = {
                etiqueta: f.etiqueta.value, titulo: f.titulo.value, descricao: f.descricao.value,
                ordem, ativo: f.ativo.checked
            };
            try {
                const editando = f.servicoId.value;
                if (editando) await enviar(`/api/admin/servicos/${encodeURIComponent(editando)}`, corpo, 'PUT');
                else await enviar('/api/admin/servicos', corpo);
                limparForm();
                mostrarOk(editando ? 'Serviço atualizado. Já aparece no site.' : 'Serviço criado. Já aparece no site.');
                await carregar();
            } catch (erro) { mostrarMsg(erro.message); }
        });
        cancelar.addEventListener('click', limparForm);
        carregar();
    }

    // ---------- Contatos ----------
    async function contatos() {
        await exigirSessao();
        const f = document.getElementById('form-contato');

        function preencher(c) {
            f.elements.telefone.value = Loja.formatarTelefone(c.telefone);
            f.elements.whatsapp.value = Loja.formatarTelefone(c.whatsapp);
            f.elements.email.value = c.email || '';
            f.elements.instagram.value = c.instagram ? '@' + c.instagram : '';
            f.elements.horario.value = c.horario || '';
            f.elements.local.value = c.local || '';
        }

        preencher(await api('/api/admin/contato'));

        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg('');
            mostrarOk('');
            const corpo = Object.fromEntries(['telefone', 'whatsapp', 'email', 'instagram', 'horario', 'local']
                .map((k) => [k, f.elements[k].value]));
            try {
                preencher(await enviar('/api/admin/contato', corpo, 'PUT'));
                mostrarOk('Contatos salvos. Já aparecem na página Contato do site.');
            } catch (erro) { mostrarMsg(erro.message); }
        });
    }

    const paginas = { login, dashboard, pedidos, produtos, servicos, contatos };
    const atual = paginas[document.body.dataset.pagina];
    if (atual) Promise.resolve().then(atual).catch((e) => { console.error(e); mostrarMsg(e.message); });
})();
