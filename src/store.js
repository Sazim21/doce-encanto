// Armazenamento simples em arquivos JSON (pasta data/).
// Serve para começar. No Render gratuito o disco é apagado a cada novo deploy,
// então o próximo passo do projeto é trocar isto por um banco de dados (Supabase).
const fs = require('fs/promises');
const path = require('path');
const iniciais = require('./dados-iniciais');

const pasta = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');

async function ler(nome, padrao) {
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
    PEDIDOS_VAZIO,
    obterProdutos: () => ler('produtos.json', iniciais.produtos),
    obterPedidos: () => ler('pedidos.json', PEDIDOS_VAZIO),
    async obterConfig() {
        const salvo = await ler('config.json', {});
        const base = iniciais.config;
        return { ...base, ...salvo, encerramento: { ...base.encerramento, ...salvo.encerramento } };
    }
};
