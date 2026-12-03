
const express = require('express');
const path = require('path');

const app = express();

// Permite receber dados em formato JSON
app.use(express.json());

// Disponibiliza os arquivos do site
app.use(express.static(path.join(__dirname, '../public')));

// Rota de teste da API
app.get('/api/status', (req, res) => {
    res.json({
        mensagem: 'Doce Encanto está funcionando!',
        status: 'online'
    });
});

module.exports = app;
