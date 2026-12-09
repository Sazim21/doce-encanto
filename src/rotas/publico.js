const express = require('express');
const store = require('../store');
const { opcoes } = require('../retiradas');

const router = express.Router();

// Proteção contra robôs: limite generoso por conexão (a escola toda pode usar o mesmo Wi-Fi/IP).
// O limite que vale para as pessoas é por telefone, mais abaixo.
const historico = new Map();
function dentroDoLimite(ip, max = 200, janelaMs = 60 * 60 * 1000) {
    const agora = Date.now();
    const recentes = (historico.get(ip) || []).filter((t) => agora - t < janelaMs);
    if (recentes.length >= max) { historico.set(ip, recentes); return false; }
    recentes.push(agora);
    historico.set(ip, recentes);
    return true;
}

const limpar = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const falha = (res, msg) => res.status(400).json({ erro: msg });

router.get('/produtos', async (req, res) => {
    const todos = await store.obterProdutos();
    res.json(todos.filter((p) => p.ativo).map(({ id, nome, descricao, precoCentavos, categoria, imagem }) =>
        ({ id, nome, descricao, precoCentavos, categoria, imagem })));
});

// Serviços e contato: sempre dados novos (sem cache), para o que a equipe edita aparecer na hora.
router.get('/servicos', async (req, res) => {
    const todos = await store.obterServicos();
    res.set('Cache-Control', 'no-store');
    res.json(todos.filter((s) => s.ativo)
        .sort((a, b) => a.ordem - b.ordem)
        .map(({ id, etiqueta, titulo, descricao }) => ({ id, etiqueta, titulo, descricao })));
});

router.get('/contato', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await store.obterContato());
});

router.get('/retiradas', async (req, res) => {
    const cfg = await store.obterConfig();
    res.json({ local: cfg.local, opcoes: opcoes(cfg) });
});

router.post('/pedidos', async (req, res) => {
    if (!dentroDoLimite(req.ip)) {
        return res.status(429).json({ erro: 'Muitos pedidos em pouco tempo. Tente novamente mais tarde.' });
    }
    const b = req.body || {};
    if (b.site) return falha(res, 'Pedido inválido.');   // campo-armadilha para robôs

    const cfg = await store.obterConfig();
    const nome = limpar(b.nome, 100);
    const turma = limpar(b.turma, 60);
    const observacoes = limpar(b.observacoes, 300);
    let telefone = String(b.telefone || '').replace(/\D/g, '');
    if ((telefone.length === 12 || telefone.length === 13) && telefone.startsWith('55')) telefone = telefone.slice(2);

    if (nome.length < 3) return falha(res, 'Informe seu nome completo.');
    if (turma.length < 1) return falha(res, 'Informe sua turma ou setor.');
    if (telefone.length < 10 || telefone.length > 11) return falha(res, 'Informe um telefone válido com DDD.');
    if (!['dinheiro', 'pix'].includes(b.pagamento)) return falha(res, 'Escolha a forma de pagamento.');
    if (b.aceitePrivacidade !== true) return falha(res, 'É preciso aceitar o uso dos dados para a encomenda.');

    const retirada = opcoes(cfg).find((o) => o.data === b.retiradaData);
    if (!retirada) return falha(res, 'Escolha uma data de retirada disponível.');

    if (!Array.isArray(b.itens) || b.itens.length === 0) return falha(res, 'Seu carrinho está vazio.');
    const quantidades = new Map();
    for (const item of b.itens) {
        const qtd = Number(item && item.qtd);
        if (typeof (item && item.id) !== 'string' || !Number.isInteger(qtd) || qtd < 1 || qtd > 20) {
            return falha(res, 'Itens do carrinho inválidos.');
        }
        quantidades.set(item.id, (quantidades.get(item.id) || 0) + qtd);
    }
    const totalDeItens = [...quantidades.values()].reduce((a, q) => a + q, 0);
    if (totalDeItens > cfg.maxItensPorPedido || [...quantidades.values()].some((q) => q > 20)) {
        return falha(res, `Cada pedido pode ter no máximo ${cfg.maxItensPorPedido} itens.`);
    }

    // Os preços vêm SEMPRE do servidor, nunca do navegador.
    const catalogo = await store.obterProdutos();
    const itens = [];
    for (const [id, qtd] of quantidades) {
        const produto = catalogo.find((p) => p.id === id && p.ativo);
        if (!produto) return falha(res, 'Um dos produtos não está mais disponível. Atualize o carrinho.');
        itens.push({ id, nome: produto.nome, precoCentavos: produto.precoCentavos, qtd });
    }
    const totalCentavos = itens.reduce((soma, i) => soma + i.precoCentavos * i.qtd, 0);

    const MAX_EM_ABERTO = 3;   // pedidos ainda não retirados por telefone
    const pedido = await store.atualizar('pedidos.json', store.PEDIDOS_VAZIO, (dados) => {
        const emAberto = dados.pedidos.filter((p) => p.cliente.telefone === telefone && ['novo', 'confirmado', 'pronto'].includes(p.status));
        if (emAberto.length >= MAX_EM_ABERTO) return null;
        dados.ultimo += 1;
        const novo = {
            id: dados.ultimo,
            numero: 'DE-' + String(dados.ultimo).padStart(4, '0'),
            criadoEm: new Date().toISOString(),
            cliente: { nome, turma, telefone },
            pagamento: b.pagamento,
            retirada: { data: retirada.data, inicio: retirada.inicio, fim: retirada.fim, local: retirada.local },
            itens, totalCentavos, observacoes,
            status: 'novo',
            pago: false
        };
        dados.pedidos.push(novo);
        return novo;
    });

    if (!pedido) {
        return falha(res, `Este telefone já tem ${MAX_EM_ABERTO} encomendas em aberto. Retire ou cancele alguma antes de fazer outra.`);
    }

    res.status(201).json({
        numero: pedido.numero,
        totalCentavos: pedido.totalCentavos,
        pagamento: pedido.pagamento,
        retirada: pedido.retirada,
        itens: pedido.itens.map(({ nome, qtd, precoCentavos }) => ({ nome, qtd, precoCentavos }))
    });
});

module.exports = router;
