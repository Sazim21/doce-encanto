require('dotenv').config({ quiet: true });   // lê o arquivo .env (senha do admin etc.)

const app = require('./src/app');

// Em hospedagens como o Render, a porta vem da variável de ambiente PORT.
// No seu computador, usa a 3000.
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Doce Encanto rodando na porta ${PORT}`);
    const s = process.env.ADMIN_SENHA;
    if (!s || s.toLowerCase().startsWith('troque-por')) {
        console.warn('Aviso: senha do admin não definida. Rode "npm run senha" para criar o .env (o painel fica desativado até lá).');
    }
});
