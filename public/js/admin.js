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

    // Janela de confirmação antes de excluir (usada em Pedidos e Serviços)
    function confirmarExclusao(texto) {
        return new Promise((resolve) => {
            const d = document.getElementById('dialogo-excluir');
            document.getElementById('dialogo-texto').textContent = texto;
            d.returnValue = '';
            d.addEventListener('close', () => resolve(d.returnValue === 'excluir'), { once: true });
            d.showModal();
        });
    }

    function mostrarOk(texto) {
        const m = document.getElementById('ok');
        if (!m) return;
        m.textContent = texto || '';
        m.hidden = !texto;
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
                            if (!(await confirmarExclusao(`Excluir o pedido ${p.numero} de ${p.cliente.nome}? Esta ação não pode ser desfeita.`))) return;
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
            f.titulo.value = s.titulo;
            f.descricao.value = s.descricao;
            f.icone.value = s.icone || '';
            f.ativo.checked = s.ativo;
            document.getElementById('titulo-form').textContent = `Editando: ${s.titulo}`;
            cancelar.hidden = false;
            mostrarOk('');
            f.scrollIntoView({ behavior: 'smooth' });
        }

        async function acao(promessa, textoOk) {
            mostrarMsg('');
            try { await promessa; if (textoOk) mostrarOk(textoOk); await carregar(); }
            catch (e) { mostrarOk(''); mostrarMsg(e.message); }
        }

        async function carregar() {
            const dados = await api('/api/admin/servicos');
            lista.replaceChildren(...(dados.length ? dados.map((s, i) => el('div', { class: `cartao-admin linha-servico${s.ativo ? '' : ' inativo'}` },
                el('span', { class: 'icone-servico', 'aria-hidden': 'true', text: s.icone || '✨' }),
                el('div', { class: 'texto-servico' },
                    el('strong', { text: s.titulo + (s.ativo ? '' : ' (oculto)') }),
                    el('div', { text: s.descricao })),
                el('div', { class: 'acoes-linha' },
                    el('button', { type: 'button', class: 'btn btn-secundario btn-pequeno', text: '↑', 'aria-label': `Subir ${s.titulo}`, disabled: i === 0,
                        onclick: () => acao(enviar(`/api/admin/servicos/${encodeURIComponent(s.id)}/mover`, { direcao: 'cima' }, 'PATCH')) }),
                    el('button', { type: 'button', class: 'btn btn-secundario btn-pequeno', text: '↓', 'aria-label': `Descer ${s.titulo}`, disabled: i === dados.length - 1,
                        onclick: () => acao(enviar(`/api/admin/servicos/${encodeURIComponent(s.id)}/mover`, { direcao: 'baixo' }, 'PATCH')) }),
                    el('button', { type: 'button', class: 'btn btn-secundario btn-pequeno', text: 'Editar', onclick: () => editar(s) }),
                    el('button', { type: 'button', class: 'btn btn-perigo btn-pequeno', text: 'Excluir', 'aria-label': `Excluir ${s.titulo}`,
                        onclick: async () => {
                            if (!(await confirmarExclusao(`Excluir o serviço "${s.titulo}"? Ele deixa de aparecer no site e não dá para desfazer.`))) return;
                            if (f.servicoId.value === s.id) limparForm();
                            acao(api(`/api/admin/servicos/${encodeURIComponent(s.id)}`, { method: 'DELETE' }), 'Serviço excluído.');
                        } }))
            )) : [el('p', { class: 'aviso', text: 'Nenhum serviço cadastrado. Use o formulário acima para criar o primeiro.' })]));
        }

        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg(''); mostrarOk('');
            const corpo = { titulo: f.titulo.value, descricao: f.descricao.value, icone: f.icone.value, ativo: f.ativo.checked };
            try {
                if (f.servicoId.value) await enviar(`/api/admin/servicos/${encodeURIComponent(f.servicoId.value)}`, corpo, 'PUT');
                else await enviar('/api/admin/servicos', corpo);
                limparForm();
                mostrarOk('Serviço salvo! Já aparece na página Serviços.');
                await carregar();
            } catch (erro) { mostrarMsg(erro.message); }
        });
        cancelar.addEventListener('click', limparForm);
        carregar();
    }

    // ---------- Contato ----------
    async function contato() {
        await exigirSessao();
        const f = document.getElementById('form-contato');
        const extras = document.getElementById('extras');

        function linhaExtra(rotulo = '', valor = '') {
            const linha = el('div', { class: 'linha-extra' },
                el('input', { type: 'text', placeholder: 'Nome (ex.: Instagram)', maxlength: 40, 'aria-label': 'Nome da informação' }),
                el('input', { type: 'text', placeholder: 'Valor (ex.: @doceencanto)', maxlength: 200, 'aria-label': 'Valor da informação' }),
                el('button', { type: 'button', class: 'btn btn-secundario btn-pequeno', text: 'Remover', onclick: () => linha.remove() }));
            linha.children[0].value = rotulo;
            linha.children[1].value = valor;
            return linha;
        }

        const dados = await api('/api/admin/contato');
        f.telefone.value = Loja.telefone(dados.telefone);
        f.whatsapp.value = Loja.telefone(dados.whatsapp);
        f.email.value = dados.email;
        f.endereco.value = dados.endereco;
        f.horario.value = dados.horario;
        extras.replaceChildren(...(dados.extras || []).map((x) => linhaExtra(x.rotulo, x.valor)));

        document.getElementById('add-extra').addEventListener('click', () => {
            if (extras.children.length >= 10) return mostrarMsg('No máximo 10 informações extras.');
            extras.append(linhaExtra());
        });

        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            mostrarMsg(''); mostrarOk('');
            const corpo = {
                telefone: f.telefone.value, whatsapp: f.whatsapp.value, email: f.email.value,
                endereco: f.endereco.value, horario: f.horario.value,
                extras: [...extras.children].map((l) => ({ rotulo: l.children[0].value, valor: l.children[1].value }))
            };
            try {
                const salvo = await enviar('/api/admin/contato', corpo, 'PUT');
                f.telefone.value = Loja.telefone(salvo.telefone);
                f.whatsapp.value = Loja.telefone(salvo.whatsapp);
                f.email.value = salvo.email;
                extras.replaceChildren(...salvo.extras.map((x) => linhaExtra(x.rotulo, x.valor)));
                mostrarOk('Contato salvo! Já aparece na página Contato.');
            } catch (erro) { mostrarMsg(erro.message); }
        });
    }

    const paginas = { login, dashboard, pedidos, produtos, servicos, contato };
    const atual = paginas[document.body.dataset.pagina];
    if (atual) Promise.resolve().then(atual).catch((e) => { console.error(e); mostrarMsg(e.message); });
})();
