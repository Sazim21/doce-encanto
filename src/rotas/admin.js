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

// ---------- Serviços ----------
const texto = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function validarServico(b = {}) {
    const titulo = texto(b.titulo, 60);
    const etiqueta = texto(b.etiqueta, 30);
    const descricao = texto(b.descricao, 400);
    const ordem = Number.isInteger(b.ordem) ? b.ordem : null;   // em branco = vai para o fim da lista
    if (titulo.length < 2) return { erro: 'Informe o título do serviço.' };
    if (descricao.length < 5) return { erro: 'Escreva a descrição do serviço.' };
    if (ordem !== null && (ordem < 1 || ordem > 99)) return { erro: 'A ordem deve ser um número de 1 a 99.' };
    return { dados: { titulo, etiqueta, descricao, ordem, ativo: b.ativo !== false } };
}

router.get('/servicos', async (req, res) => {
    const lista = await store.obterServicos();
    res.json(lista.slice().sort((a, b) => a.ordem - b.ordem));
});

router.post('/servicos', async (req, res) => {
    const { erro, dados } = validarServico(req.body);
    if (erro) return falha(res, erro);
    const criado = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const fim = Math.min(99, Math.max(0, ...lista.map((s) => s.ordem || 0)) + 1);
        const novo = { id: criarId(dados.titulo, lista), ...dados, ordem: dados.ordem ?? fim };
        lista.push(novo);
        return novo;
    });
    res.status(201).json(criado);
});

router.put('/servicos/:id', async (req, res) => {
    const { erro, dados } = validarServico(req.body);
    if (erro) return falha(res, erro);
    const atualizado = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const s = lista.find((x) => x.id === req.params.id);
        if (!s) return null;
        Object.assign(s, dados, { ordem: dados.ordem ?? s.ordem });
        return s;
    });
    if (!atualizado) return falha(res, 'Serviço não encontrado.', 404);
    res.json(atualizado);
});

router.delete('/servicos/:id', async (req, res) => {
    const removido = await store.atualizar('servicos.json', iniciais.servicos, (lista) => {
        const posicao = lista.findIndex((x) => x.id === req.params.id);
        if (posicao === -1) return null;
        return lista.splice(posicao, 1)[0];
    });
    if (!removido) return falha(res, 'Serviço não encontrado.', 404);
    res.json({ ok: true });
});

// ---------- Contato ----------
function validarContato(b = {}) {
    const dados = {};
    for (const [campo, rotulo] of [['telefone', 'Telefone'], ['whatsapp', 'WhatsApp']]) {
        let n = String(b[campo] || '').replace(/\D/g, '');
        if ((n.length === 12 || n.length === 13) && n.startsWith('55')) n = n.slice(2);
        if (n && (n.length < 10 || n.length > 11)) return { erro: `${rotulo} inválido. Use DDD + número, por exemplo (11) 91234-5678.` };
        dados[campo] = n;
    }
    const email = texto(b.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: 'E-mail inválido. Exemplo: contato@exemplo.com.br' };
    dados.email = email;

    const instagram = texto(b.instagram, 31).replace(/^@/, '');
    if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return { erro: 'Instagram inválido. Use só letras, números, ponto e sublinhado, por exemplo @doceencanto.' };
    dados.instagram = instagram;

    dados.horario = texto(b.horario, 100);
    dados.local = texto(b.local, 120);
    return { dados };
}

router.get('/contato', async (req, res) => res.json(await store.obterContato()));

router.put('/contato', async (req, res) => {
    const { erro, dados } = validarContato(req.body);
    if (erro) return falha(res, erro);
    const salvo = await store.atualizar('contato.json', iniciais.contato, (atual) => {
        Object.assign(atual, dados);
        return { ...atual };
    });
    res.json(salvo);
});

module.exports = router;
