require('dotenv').config({ quiet: true });   // lê o arquivo .env (senha do admin etc.)

const app = require('./src/app');
const store = require('./src/store');

// Em hospedagens como o Render, a porta vem da variável de ambiente PORT.
// No seu computador, usa a 3000.
const PORT = process.env.PORT || 3000;

store.iniciar()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Doce Encanto rodando na porta ${PORT} (dados em: ${store.modo()})`);
            const s = process.env.ADMIN_SENHA;
            if (!s || s.toLowerCase().startsWith('troque-por')) {
                console.warn('Aviso: senha do admin não definida. Rode "npm run senha" para criar o .env (o painel fica desativado até lá).');
            }
            if (store.modo() === 'arquivos' && process.env.NODE_ENV === 'production') {
                console.warn('Aviso: sem DATABASE_URL os dados ficam em arquivos e serão PERDIDOS a cada deploy.');
            }
        });
    })
    .catch((erro) => {
        console.error('Não foi possível conectar ao banco de dados:', erro.message);
        process.exit(1);
    });
