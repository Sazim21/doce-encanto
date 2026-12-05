const express = require('express');
const path = require('path');
const publico = require('./rotas/publico');
const admin = require('./rotas/admin');
const { exigirAdminPagina } = require('./auth');
const store = require('./store');

const app = express();

app.set('trust proxy', 1);          // o Render fica na frente do servidor
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
    next();
});

// Permite receber dados em formato JSON
app.use(express.json({ limit: '20kb' }));

// Rota de teste da API
app.get('/api/status', (req, res) => {
    res.json({ mensagem: 'Doce Encanto está funcionando!', status: 'online', armazenamento: store.modo() });
});

app.use('/api/admin', admin);
app.use('/api', publico);
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// Páginas do admin só abrem para quem fez login
app.use('/admin', exigirAdminPagina);

// Disponibiliza os arquivos do site
app.use(express.static(path.join(__dirname, '../public')));

app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Dados inválidos.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ erro: 'Dados grandes demais.' });
    console.error(err);
    res.status(500).json({ erro: 'Erro interno. Tente novamente.' });
});

module.exports = app;
