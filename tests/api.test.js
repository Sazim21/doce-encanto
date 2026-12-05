// Testes automáticos da API. Rode com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'doce-'));
process.env.ADMIN_SENHA = 'senha-de-teste';
process.env.SESSAO_SEGREDO = 'segredo-de-teste';

// Para testar também contra um PostgreSQL de verdade:  TEST_DATABASE_URL=postgresql://... npm test
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;

const app = require('../src/app');
const store = require('../src/store');
let servidor, base, cookie, retirada;

const chamar = (url, { corpo, metodo, headers = {} } = {}) => fetch(base + url, {
    method: metodo || (corpo ? 'POST' : 'GET'),
    headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: corpo ? JSON.stringify(corpo) : undefined,
    redirect: 'manual'
});

const pedidoValido = () => ({
    nome: 'Maria da Silva', turma: '2º DS', telefone: '(11) 91234-5678', pagamento: 'pix',
    retiradaData: retirada, aceitePrivacidade: true, itens: [{ id: 'beijinho', qtd: 2 }]
});

test.before(async () => {
    if (process.env.DATABASE_URL) {
        await store.iniciar();
        const { Client } = require('pg');
        const c = new Client({ connectionString: process.env.DATABASE_URL });
        await c.connect();
        await c.query('DELETE FROM documentos');
        await c.end();
    }
    await new Promise((ok) => { servidor = app.listen(0, '127.0.0.1', ok); });
    base = `http://127.0.0.1:${servidor.address().port}`;
});
test.after(async () => { servidor.close(); await store.encerrar(); });

test('lista produtos ativos e tem datas de retirada', async () => {
    const produtos = await (await chamar('/api/produtos')).json();
    assert.ok(produtos.length > 0);
    const r = await (await chamar('/api/retiradas')).json();
    assert.ok(r.opcoes.length > 0);
    assert.equal(new Date(r.opcoes[0].data + 'T12:00:00Z').getUTCDay(), 3);   // quarta
    retirada = r.opcoes[0].data;
});

test('cria pedido e calcula o total no servidor (ignora preço enviado)', async () => {
    const corpo = pedidoValido();
    corpo.itens = [{ id: 'beijinho', qtd: 2, precoCentavos: 1 }];
    const r = await chamar('/api/pedidos', { corpo });
    assert.equal(r.status, 201);
    const dados = await r.json();
    assert.equal(dados.numero, 'DE-0001');
    assert.equal(dados.totalCentavos, 600);
    assert.equal(dados.telefone, undefined);   // não devolve o telefone
});

test('recusa dados inválidos', async () => {
    const casos = [
        { telefone: '123' }, { pagamento: 'cartao' }, { retiradaData: '2020-01-01' }, { nome: 'A' },
        { aceitePrivacidade: false }, { itens: [] }, { itens: [{ id: 'nao-existe', qtd: 1 }] },
        { itens: [{ id: 'beijinho', qtd: 0 }] }, { site: 'robo' }
    ];
    for (const alteracao of casos) {
        const r = await chamar('/api/pedidos', { corpo: { ...pedidoValido(), ...alteracao } });
        assert.equal(r.status, 400, JSON.stringify(alteracao));
    }
});

test('limita 3 pedidos em aberto por telefone', async () => {
    const outro = { ...pedidoValido(), telefone: '11 98888-7777' };
    for (let i = 0; i < 3; i++) assert.equal((await chamar('/api/pedidos', { corpo: outro })).status, 201);
    const quarto = await chamar('/api/pedidos', { corpo: outro });
    assert.equal(quarto.status, 400);
    assert.match((await quarto.json()).erro, /em aberto/);
});

test('admin exige login', async () => {
    assert.equal((await chamar('/api/admin/pedidos')).status, 401);
    const pagina = await chamar('/admin/pedidos.html');
    assert.equal(pagina.status, 302);
    assert.equal(pagina.headers.get('location'), '/admin/login.html');
    assert.equal((await chamar('/admin/login.html')).status, 200);
    assert.equal((await chamar('/api/admin/login', { corpo: { senha: 'errada' } })).status, 401);
});

test('admin faz login, vê e atualiza pedidos', async () => {
    const login = await chamar('/api/admin/login', { corpo: { senha: 'senha-de-teste' } });
    assert.equal(login.status, 200);
    cookie = login.headers.getSetCookie()[0].split(';')[0];
    assert.match(login.headers.getSetCookie()[0], /HttpOnly/i);
    const h = { Cookie: cookie };

    const lista = await (await chamar('/api/admin/pedidos', { headers: h })).json();
    assert.equal(lista.length, 4);   // 1 da Maria + 3 do outro telefone
    assert.equal(lista.at(-1).cliente.telefone, '11912345678');

    const r = await chamar('/api/admin/pedidos/1', { metodo: 'PATCH', corpo: { status: 'pronto', pago: true }, headers: h });
    assert.equal(r.status, 200);
    assert.equal((await chamar('/api/admin/pedidos/1', { metodo: 'PATCH', corpo: { status: 'xyz' }, headers: h })).status, 400);
    assert.equal((await chamar('/api/admin/pedidos/99', { metodo: 'PATCH', corpo: { status: 'novo' }, headers: h })).status, 404);

    const resumo = await (await chamar('/api/admin/resumo', { headers: h })).json();
    assert.equal(resumo.porStatus.pronto, 1);
    assert.equal(resumo.porStatus.novo, 3);
    assert.equal(resumo.totalRecebidoCentavos, 600);
    assert.deepEqual(resumo.producao[0].itens, [{ nome: 'Beijinho', qtd: 8 }]);
});

test('admin cria, edita e oculta produtos', async () => {
    const h = { Cookie: cookie };
    const novo = { nome: 'Torta de limão', descricao: 'Fatia', precoCentavos: 900, categoria: 'Bolos', imagem: '', ativo: true };
    const criado = await (await chamar('/api/admin/produtos', { corpo: novo, headers: h })).json();
    assert.equal(criado.id, 'torta-de-limao');

    assert.equal((await chamar('/api/admin/produtos', { corpo: { ...novo, imagem: 'javascript:alert(1)' }, headers: h })).status, 400);
    assert.equal((await chamar('/api/admin/produtos', { corpo: { ...novo, precoCentavos: -5 }, headers: h })).status, 400);

    await chamar('/api/admin/produtos/torta-de-limao', { metodo: 'PUT', corpo: { ...novo, ativo: false }, headers: h });
    const publicos = await (await chamar('/api/produtos')).json();
    assert.ok(!publicos.some((p) => p.id === 'torta-de-limao'));
});

test('admin exclui pedido', async () => {
    assert.equal((await chamar('/api/admin/pedidos/2', { metodo: 'DELETE' })).status, 401);   // sem login
    const h = { Cookie: cookie };
    const r = await chamar('/api/admin/pedidos/2', { metodo: 'DELETE', headers: h });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).numero, 'DE-0002');
    assert.equal((await chamar('/api/admin/pedidos/2', { metodo: 'DELETE', headers: h })).status, 404);
    const lista = await (await chamar('/api/admin/pedidos', { headers: h })).json();
    assert.equal(lista.length, 3);
    assert.ok(!lista.some((p) => p.id === 2));
});

test('logout responde ok', async () => {
    const r = await chamar('/api/admin/logout', { corpo: {} });
    assert.equal(r.status, 200);
});
