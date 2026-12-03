
const app = require('./src/app');

const PORT = 3000;

app.listen(PORT, () => {
    console.log(`Doce Encanto rodando em http://localhost:${PORT}`);
});
