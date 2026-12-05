// Cria ou atualiza o arquivo .env com a senha do admin.
// Uso: npm run senha
// (rode de novo sempre que quiser trocar a senha)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const arquivo = path.join(__dirname, '..', '.env');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

rl.question('Digite a nova senha do admin (mínimo 8 caracteres): ', (resposta) => {
    rl.close();
    const senha = resposta.trim();

    if (senha.length < 8) { console.error('\nSenha curta demais. Use pelo menos 8 caracteres.'); process.exit(1); }
    if (/["\\\r\n]/.test(senha)) { console.error('\nNão use aspas (") nem barra invertida (\\) na senha.'); process.exit(1); }
    if (senha.toLowerCase().startsWith('troque-por')) { console.error('\nEscolha uma senha sua, não o texto de exemplo.'); process.exit(1); }

    let conteudo = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : '';
    const definir = (chave, valor) => {
        const linha = `${chave}="${valor}"`;
        const regex = new RegExp(`^${chave}=.*$`, 'm');
        conteudo = regex.test(conteudo) ? conteudo.replace(regex, () => linha) : (conteudo.trimEnd() + '\n' + linha + '\n').trimStart();
    };

    definir('ADMIN_SENHA', senha);
    if (!/^SESSAO_SEGREDO=.+$/m.test(conteudo) || /SESSAO_SEGREDO="?troque-por/.test(conteudo)) {
        definir('SESSAO_SEGREDO', crypto.randomBytes(32).toString('hex'));
    }

    fs.writeFileSync(arquivo, conteudo);
    console.log('\nPronto! Arquivo .env salvo. Reinicie o servidor (npm run dev) e entre em /admin/login.html');
    console.log('Lembre: este arquivo NÃO vai para o GitHub, e no Render a senha é cadastrada em Environment.');
});
