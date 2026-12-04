const app = require('./src/app');

// Em hospedagens como o Render, a porta vem da variável de ambiente PORT.
// No seu computador, usa a 3000.
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Doce Encanto rodando na porta ${PORT}`);
});
