require('dotenv').config({ quiet: true });   // lê o arquivo .env (senha do admin etc.)

const app = require('./src/app');

// Em hospedagens como o Render, a porta vem da variável de ambiente PORT.
// No seu computador, usa a 3000.
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Doce Encanto rodando na porta ${PORT}`);
    if (!process.env.ADMIN_SENHA) {
        console.warn('Aviso: ADMIN_SENHA não definida. O painel admin ficará desativado (veja o README).');
    }
});
