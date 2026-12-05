// Testa a conexão com o banco (Supabase) e, se der certo, salva DATABASE_URL no .env.
// Uso: npm run banco
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Client } = require('pg');

const arquivo = path.join(__dirname, '..', '.env');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

console.log('No Supabase: botão "Connect" > "Session pooler" > copie a string e troque [YOUR-PASSWORD] pela senha do banco.\n');

rl.question('Cole aqui a connection string: ', async (resposta) => {
    rl.close();
    const url = resposta.trim().replace(/^"|"$/g, '');

    if (!/^postgres(ql)?:\/\//.test(url)) return sair('Isso não parece uma connection string (deve começar com postgresql://).');
    if (/\[YOUR-PASSWORD\]|\[.*\]/.test(url)) return sair('Ainda tem um trecho entre colchetes [ ]. Troque [YOUR-PASSWORD] pela senha real do banco (sem os colchetes).');
    if (/["\\\s]/.test(url)) return sair('A string não pode ter espaços, aspas nem barra invertida.');

    let host;
    try { host = new URL(url).hostname; } catch { return sair('String inválida. Se a senha tem símbolos (@ : / # ?), troque a senha do banco por uma só com letras e números.'); }
    if (host.startsWith('db.') && host.endsWith('.supabase.co')) {
        console.log('\nAtenção: esta é a conexão DIRETA, que não funciona no Render (só IPv6). Use a "Session pooler".');
    }

    console.log('\nTestando a conexão...');
    const local = /^(localhost|127\.0\.0\.1)$/.test(host);
    const cliente = new Client({ connectionString: url, connectionTimeoutMillis: 10000, ssl: local ? false : { rejectUnauthorized: false } });
    try {
        await cliente.connect();
        await cliente.query('SELECT 1');
        await cliente.end();
    } catch (e) {
        return sair(`Não conectou: ${e.message}\nConfira a senha e se escolheu "Session pooler".`);
    }

    let conteudo = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : '';
    const linha = `DATABASE_URL="${url}"`;
    conteudo = /^DATABASE_URL=.*$/m.test(conteudo)
        ? conteudo.replace(/^DATABASE_URL=.*$/m, () => linha)
        : (conteudo.trimEnd() + '\n' + linha + '\n').trimStart();
    fs.writeFileSync(arquivo, conteudo);

    console.log('Conectou! DATABASE_URL salva no .env. Reinicie o servidor (npm run dev).');
    console.log('No Render, cadastre a mesma DATABASE_URL em Environment (o .env não vai para o GitHub).');
});

function sair(mensagem) {
    console.error('\n' + mensagem);
    process.exit(1);
}
