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
let tabelaPronta = null;

function banco() {
    const url = process.env.DATABASE_URL;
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
    if (process.env.DATABASE_URL) return lerBanco(nome, padrao);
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
    if (process.env.DATABASE_URL) return atualizarBanco(nome, padrao, alteracao);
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
    modo: () => (process.env.DATABASE_URL ? 'banco' : 'arquivos'),
    // Confere a conexão ao ligar o servidor (cria a tabela se preciso)
    async iniciar() { if (process.env.DATABASE_URL) await garantirTabela(); },
    async encerrar() { if (pool) { await pool.end(); pool = null; tabelaPronta = null; } },
    PEDIDOS_VAZIO,
    obterProdutos: () => ler('produtos.json', iniciais.produtos),
    obterPedidos: () => ler('pedidos.json', PEDIDOS_VAZIO),
    async obterConfig() {
        const salvo = await ler('config.json', {});
        const base = iniciais.config;
        return { ...base, ...salvo, encerramento: { ...base.encerramento, ...salvo.encerramento } };
    }
};
