const express = require('express');
const store = require('../store');
const iniciais = require('../dados-iniciais');
const auth = require('../auth');

const router = express.Router();
const STATUS = ['novo', 'confirmado', 'pronto', 'retirado', 'cancelado'];
const falha = (res, msg, codigo = 400) => res.status(codigo).json({ erro: msg });

// ---------- Login (aberto) ----------
router.post('/login', (req, res) => {
    if (!auth.senhaConfigurada()) return falha(res, 'Senha do admin não definida. Rode "npm run senha" no projeto (veja o README).', 503);
    if (auth.bloqueado(req.ip)) return falha(res, 'Muitas tentativas. Aguarde 15 minutos.', 429);
    if (!auth.senhaCorreta(String((req.body && req.body.senha) || ''))) {
        auth.registrarFalha(req.ip);
        return falha(res, 'Senha incorreta.', 401);
    }
    auth.limparFalhas(req.ip);
    res.cookie('admin', auth.criarToken(), { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: auth.OITO_HORAS });
    res.json({ ok: true });
});

router.post('/logout', (req, res) => {
    res.clearCookie('admin');
    res.json({ ok: true });
});

// ---------- Tudo daqui para baixo exige login ----------
router.use(auth.exigirAdminApi);

router.get('/sessao', (req, res) => res.json({ ok: true }));

router.get('/resumo', async (req, res) => {
    const { pedidos } = await store.obterPedidos();
    const porStatus = Object.fromEntries(STATUS.map((s) => [s, 0]));
    let totalRecebidoCentavos = 0;
    const producao = new Map();   // data de retirada -> { pedidos, itens }
    for (const p of pedidos) {
        porStatus[p.status] += 1;
        if (p.pago && p.status !== 'cancelado') totalRecebidoCentavos += p.totalCentavos;
        if (p.status === 'retirado' || p.status === 'cancelado') continue;
        const dia = producao.get(p.retirada.data) || { data: p.retirada.data, pedidos: 0, itens: new Map() };
        dia.pedidos += 1;
        for (const i of p.itens) dia.itens.set(i.nome, (dia.itens.get(i.nome) || 0) + i.qtd);
        producao.set(p.retirada.data, dia);
    }
    res.json({
        totalPedidos: pedidos.length,
        porStatus,
        totalRecebidoCentavos,
        producao: [...producao.values()]
            .sort((a, b) => a.data.localeCompare(b.data))
            .map((d) => ({ data: d.data, pedidos: d.pedidos, itens: [...d.itens].map(([nome, qtd]) => ({ nome, qtd })) }))
    });
});

router.get('/pedidos', async (req, res) => {
    const { status, retirada } = req.query;
    let { pedidos } = await store.obterPedidos();
    if (typeof status === 'string' && status) pedidos = pedidos.filter((p) => p.status === status);
    if (typeof retirada === 'string' && retirada) pedidos = pedidos.filter((p) => p.retirada.data === retirada);
    res.json(pedidos.slice().sort((a, b) => b.id - a.id));
});

router.patch('/pedidos/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { status, pago } = req.body || {};
    if (status !== undefined && !STATUS.includes(status)) return falha(res, 'Status inválido.');
    if (pago !== undefined && typeof pago !== 'boolean') return falha(res, 'Valor de pagamento inválido.');
    const pedido = await store.atualizar('pedidos.json', store.PEDIDOS_VAZIO, (dados) => {
        const p = dados.pedidos.find((x) => x.id === id);
        if (!p) return null;
        if (status !== undefined) p.status = status;
        if (pago !== undefined) p.pago = pago;
        p.atualizadoEm = new Date().toISOString();
        return p;
    });
    if (!pedido) return falha(res, 'Pedido não encontrado.', 404);
    res.json(pedido);
});

// Exclui o pedido de vez (não dá para desfazer). O número dos próximos pedidos continua a sequência.
router.delete('/pedidos/:id', async (req, res) => {
    const id = Number(req.params.id);
    const removido = await store.atualizar('pedidos.json', store.PEDIDOS_VAZIO, (dados) => {
        const posicao = dados.pedidos.findIndex((x) => x.id === id);
        if (posicao === -1) return null;
        return dados.pedidos.splice(posicao, 1)[0];
    });
    if (!removido) return falha(res, 'Pedido não encontrado.', 404);
    res.json({ ok: true, numero: removido.numero });
});

// ---------- Produtos ----------
function validarProduto(b = {}) {
    const nome = typeof b.nome === 'string' ? b.nome.trim().slice(0, 80) : '';
    const descricao = typeof b.descricao === 'string' ? b.descricao.trim().slice(0, 300) : '';
    const categoria = typeof b.categoria === 'string' && b.categoria.trim() ? b.categoria.trim().slice(0, 40) : 'Outros';
    const imagem = typeof b.imagem === 'string' && b.imagem.trim() ? b.imagem.trim() : iniciais.SEM_FOTO;
    if (nome.length < 2) return { erro: 'Informe o nome do produto.' };
    if (!Number.isInteger(b.precoCentavos) || b.precoCentavos < 1 || b.precoCentavos > 100000) {
        return { erro: 'Preço inválido (entre R$ 0,01 e R$ 1.000,00).' };
    }
    // Só aceita imagem da própria pasta do site ou link https (bloqueia "javascript:" e similares).
    if (imagem.length > 300 || !/^(\/images\/[\w\-./]+|https:\/\/\S+)$/.test(imagem)) {
        return { erro: 'Imagem inválida. Use /images/produtos/arquivo.jpg ou um link https.' };
    }
    return { dados: { nome, descricao, categoria, imagem, precoCentavos: b.precoCentavos, ativo: b.ativo !== false } };
}

const criarId = (nome, existentes) => {
    const base = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'produto';
    let id = base, n = 2;
    while (existentes.some((p) => p.id === id)) id = `${base}-${n++}`;
    return id;
};

// ---------- Serviços ----------
function validarServico(b = {}) {
    const titulo = typeof b.titulo === 'string' ? b.titulo.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const descricao = typeof b.descricao === 'string' ? b.descricao.trim().slice(0, 400) : '';
    const icone = typeof b.icone === 'string' ? b.icone.trim() : '';
    if (titulo.length < 2) return { erro: 'Informe o título do serviço.' };
    if (descricao.length < 5) return { erro: 'Escreva uma descrição para o serviço.' };
    if (Array.from(icone).length > 4) return { erro: 'O ícone deve ser um emoji (no máximo 4 caracteres).' };
    return { dados: { titulo, descricao, icone, ativo: b.ativo !== false } };
}

router.get('/servicos', async (req, res) => res.json(await store.obterServicos()));

router.post('/servicos', async (req, res) => {
    const { erro, dados } = validarServico(req.body);
    if (erro) return falha(res, erro);
    const criado = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const novo = { id: criarId(dados.titulo, lista), ...dados };
        lista.push(novo);
        return novo;
    });
    res.status(201).json(criado);
});

router.put('/servicos/:id', async (req, res) => {
    const { erro, dados } = validarServico(req.body);
    if (erro) return falha(res, erro);
    const atualizado = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const item = lista.find((x) => x.id === req.params.id);
        if (!item) return null;
        Object.assign(item, dados);
        return item;
    });
    if (!atualizado) return falha(res, 'Serviço não encontrado.', 404);
    res.json(atualizado);
});

router.delete('/servicos/:id', async (req, res) => {
    const removido = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const i = lista.findIndex((x) => x.id === req.params.id);
        return i === -1 ? null : lista.splice(i, 1)[0];
    });
    if (!removido) return falha(res, 'Serviço não encontrado.', 404);
    res.json({ ok: true });
});

// Muda a posição do serviço na página (direcao: "cima" ou "baixo")
router.patch('/servicos/:id/mover', async (req, res) => {
    const { direcao } = req.body || {};
    if (!['cima', 'baixo'].includes(direcao)) return falha(res, 'Direção inválida.');
    const lista = await store.atualizar('servicos.json', iniciais.servicos, (itens) => {
        const i = itens.findIndex((x) => x.id === req.params.id);
        if (i === -1) return null;
        const j = direcao === 'cima' ? i - 1 : i + 1;
        if (j >= 0 && j < itens.length) [itens[i], itens[j]] = [itens[j], itens[i]];
        return itens.slice();
    });
    if (!lista) return falha(res, 'Serviço não encontrado.', 404);
    res.json(lista);
});

// ---------- Contato ----------
const texto = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
function soDigitosDoTelefone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    return d;
}

function validarContato(b = {}) {
    const telefone = soDigitosDoTelefone(b.telefone);
    const whatsapp = soDigitosDoTelefone(b.whatsapp);
    if (telefone && ![10, 11].includes(telefone.length)) return { erro: 'Telefone inválido. Informe o DDD e o número.' };
    if (whatsapp && ![10, 11].includes(whatsapp.length)) return { erro: 'WhatsApp inválido. Informe o DDD e o número.' };
    const email = texto(b.email, 120).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erro: 'E-mail inválido.' };

    const extras = [];
    if (b.extras !== undefined && !Array.isArray(b.extras)) return { erro: 'Informações extras inválidas.' };
    for (const item of b.extras || []) {
        const rotulo = texto(item && item.rotulo, 40);
        const valor = texto(item && item.valor, 200);
        if (!rotulo && !valor) continue;
        if (!rotulo || !valor) return { erro: 'Preencha o nome e o valor de cada informação extra.' };
        extras.push({ rotulo, valor });
    }
    if (extras.length > 10) return { erro: 'No máximo 10 informações extras.' };

    return { dados: { telefone, whatsapp, email, endereco: texto(b.endereco, 200), horario: texto(b.horario, 120), extras } };
}

router.get('/contato', async (req, res) => res.json(await store.obterContato()));

router.put('/contato', async (req, res) => {
    const { erro, dados } = validarContato(req.body);
    if (erro) return falha(res, erro);
    await store.atualizar('contato.json', iniciais.contato, (atual) => {
        for (const chave of Object.keys(atual)) delete atual[chave];
        Object.assign(atual, dados);
    });
    res.json(dados);
});

router.get('/produtos', async (req, res) => res.json(await store.obterProdutos()));

router.post('/produtos', async (req, res) => {
    const { erro, dados } = validarProduto(req.body);
    if (erro) return falha(res, erro);
    const criado = await store.atualizar('produtos.json', iniciais.produtos, (lista) => {
        const novo = { id: criarId(dados.nome, lista), ...dados };
        lista.push(novo);
        return novo;
    });
    res.status(201).json(criado);
});

router.put('/produtos/:id', async (req, res) => {
    const { erro, dados } = validarProduto(req.body);
    if (erro) return falha(res, erro);
    const atualizado = await store.atualizar('produtos.json', iniciais.produtos, (lista) => {
        const p = lista.find((x) => x.id === req.params.id);
        if (!p) return null;
        Object.assign(p, dados);
        return p;
    });
    if (!atualizado) return falha(res, 'Produto não encontrado.', 404);
    res.json(atualizado);
});

module.exports = router;
