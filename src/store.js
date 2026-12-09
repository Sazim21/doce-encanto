// Armazenamento dos dados (produtos, pedidos, configurações).
//  - Com DATABASE_URL definida: guarda no banco PostgreSQL (Supabase). É o modo para produção.
//  - Sem DATABASE_URL: guarda em arquivos JSON na pasta data/ (bom para testar no computador;
//    no Render gratuito o disco é apagado a cada deploy, então NÃO use assim online).
const fs = require('fs/promises');
const path = require('path');
const iniciais = require('./dados-iniciais');

const pasta = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');

// ---------- Modo banco de dados (PostgreSQL) ----------
let pool = null;

// Aceita o valor mesmo se vier com aspas, espaços ou com "DATABASE_URL=" na frente
// (acontece ao copiar a linha do .env para o painel do Render).
function urlDoBanco() {
    return (process.env.DATABASE_URL || '').trim()
        .replace(/^DATABASE_URL\s*=\s*/i, '')
        .replace(/^["']+|["']+$/g, '')
        .trim();
}

// Traduz o erro do banco em uma dica clara (sem mostrar a senha).
function explicarErroBanco(e) {
    let host = '?', usuario = '?';
    try { const u = new URL(urlDoBanco()); host = u.hostname; usuario = decodeURIComponent(u.username); } catch { /* string inválida */ }
    const texto = `${e.code || ''} ${e.message || ''}`;
    let dica = 'Confira a DATABASE_URL no Render (Environment) e se o projeto do Supabase está ativo.';
    if (host === '?' || /invalid url|invalid connection/i.test(texto)) {
        dica = 'A DATABASE_URL está mal formada. Cole só a string (começa com postgresql://), sem aspas, e use uma senha do banco só com letras e números.';
    } else if (/ENETUNREACH|EHOSTUNREACH/.test(texto) || (host.startsWith('db.') && host.endsWith('.supabase.co'))) {
        dica = 'Parece a conexão DIRETA do Supabase (só IPv6), que o Render não alcança. Use Connect > Session pooler (o endereço termina em pooler.supabase.com).';
    } else if (/ENOTFOUND|EAI_AGAIN/.test(texto)) {
        dica = 'O endereço do servidor não foi encontrado. Confira a string e veja se o projeto do Supabase não está pausado (Restore project).';
    } else if (/28P01|password authentication failed/i.test(texto)) {
        dica = 'Senha do banco incorreta na DATABASE_URL. Redefina a senha em Supabase > Project Settings > Database e atualize a string.';
    } else if (/tenant or user not found/i.test(texto)) {
        dica = 'Usuário ou projeto não encontrado. Use a string exata do Session pooler (o usuário é postgres.CODIGO-DO-PROJETO) e confira se o projeto está ativo.';
    } else if (/timeout|ETIMEDOUT/i.test(texto)) {
        dica = 'Tempo esgotado ao conectar. Confira se o projeto do Supabase está ativo e se a string é a do Session pooler.';
    }
    return `Detalhe: ${texto.trim()}\nServidor tentado: ${host} (usuário: ${usuario})\nDica: ${dica}`;
}
let tabelaPronta = null;

function banco() {
    const url = urlDoBanco();
    if (!url) return null;
    if (!pool) {
        const { Pool } = require('pg');
        const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
        pool = new Pool({
            connectionString: url,
            max: 5,
            connectionTimeoutMillis: 10000,
            ssl: local ? false : { rejectUnauthorized: false }   // o Supabase exige conexão segura
        });
        pool.on('error', (e) => console.error('Erro na conexão com o banco:', e.message));
    }
    return pool;
}

// Cria a tabela na primeira vez. RLS ligado = a API pública do Supabase não consegue ler os dados;
// só este servidor (conectado direto ao banco) enxerga.
function garantirTabela() {
    tabelaPronta ||= (async () => {
        const db = banco();
        await db.query(`CREATE TABLE IF NOT EXISTS documentos (
            nome text PRIMARY KEY,
            dados jsonb NOT NULL,
            atualizado_em timestamptz NOT NULL DEFAULT now()
        )`);
        await db.query('ALTER TABLE documentos ENABLE ROW LEVEL SECURITY');
    })().catch((e) => { tabelaPronta = null; throw e; });
    return tabelaPronta;
}

async function lerBanco(nome, padrao) {
    await garantirTabela();
    const { rows } = await banco().query('SELECT dados FROM documentos WHERE nome = $1', [nome]);
    return rows.length ? rows[0].dados : structuredClone(padrao);
}

// Uma transação por alteração; FOR UPDATE impede dois pedidos simultâneos de se atropelarem.
async function atualizarBanco(nome, padrao, alteracao) {
    await garantirTabela();
    const cliente = await banco().connect();
    try {
        await cliente.query('BEGIN');
        await cliente.query('INSERT INTO documentos (nome, dados) VALUES ($1, $2) ON CONFLICT (nome) DO NOTHING', [nome, JSON.stringify(padrao)]);
        const { rows } = await cliente.query('SELECT dados FROM documentos WHERE nome = $1 FOR UPDATE', [nome]);
        const dados = rows[0].dados;
        const resultado = await alteracao(dados);
        await cliente.query('UPDATE documentos SET dados = $2, atualizado_em = now() WHERE nome = $1', [nome, JSON.stringify(dados)]);
        await cliente.query('COMMIT');
        return resultado;
    } catch (e) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        cliente.release();
    }
}

// ---------- Modo arquivos ----------
async function ler(nome, padrao) {
    if (urlDoBanco()) return lerBanco(nome, padrao);
    try {
        return JSON.parse(await fs.readFile(path.join(pasta(), nome), 'utf8'));
    } catch (e) {
        if (e.code === 'ENOENT') return structuredClone(padrao);
        throw e;
    }
}

async function gravar(nome, dados) {
    await fs.mkdir(pasta(), { recursive: true });
    const arquivo = path.join(pasta(), nome);
    const temporario = arquivo + '.tmp';
    await fs.writeFile(temporario, JSON.stringify(dados, null, 2));
    await fs.rename(temporario, arquivo);   // troca o arquivo de uma vez, sem deixar pela metade
}

// Fila: só uma alteração por vez, para dois pedidos simultâneos não se atropelarem.
let fila = Promise.resolve();
function atualizar(nome, padrao, alteracao) {
    if (urlDoBanco()) return atualizarBanco(nome, padrao, alteracao);
    const tarefa = fila.then(async () => {
        const dados = await ler(nome, padrao);
        const resultado = await alteracao(dados);
        await gravar(nome, dados);
        return resultado;
    });
    fila = tarefa.catch(() => {});
    return tarefa;
}

const PEDIDOS_VAZIO = { ultimo: 0, pedidos: [] };

module.exports = {
    atualizar,
    modo: () => (urlDoBanco() ? 'banco' : 'arquivos'),
    explicarErroBanco,
    // Confere a conexão ao ligar o servidor (cria a tabela se preciso)
    async iniciar() { if (urlDoBanco()) await garantirTabela(); },
    async encerrar() { if (pool) { await pool.end(); pool = null; tabelaPronta = null; } },
    PEDIDOS_VAZIO,
    obterProdutos: () => ler('produtos.json', iniciais.produtos),
    obterPedidos: () => ler('pedidos.json', PEDIDOS_VAZIO),
    obterServicos: () => ler('servicos.json', iniciais.servicos),
    async obterContato() {
        const salvo = await ler('contato.json', {});
        return { ...iniciais.contato, ...salvo };
    },
    async obterConfig() {
        const salvo = await ler('config.json', {});
        const base = iniciais.config;
        return { ...base, ...salvo, encerramento: { ...base.encerramento, ...salvo.encerramento } };
    }
};
