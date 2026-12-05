// Login do painel admin: senha vinda do .env + cookie assinado (sem bibliotecas extras).
const crypto = require('crypto');

const OITO_HORAS = 8 * 60 * 60 * 1000;
let segredoTemporario;

function segredo() {
    if (process.env.SESSAO_SEGREDO) return process.env.SESSAO_SEGREDO;
    segredoTemporario ||= crypto.randomBytes(32).toString('hex');   // só para desenvolvimento
    return segredoTemporario;
}

const assinar = (texto) => crypto.createHmac('sha256', segredo()).update(texto).digest('base64url');

function criarToken() {
    const dados = Buffer.from(JSON.stringify({ exp: Date.now() + OITO_HORAS })).toString('base64url');
    return `${dados}.${assinar(dados)}`;
}

function tokenValido(token) {
    if (typeof token !== 'string') return false;
    const [dados, assinatura] = token.split('.');
    if (!dados || !assinatura) return false;
    const esperada = assinar(dados);
    const a = Buffer.from(assinatura), b = Buffer.from(esperada);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    try { return JSON.parse(Buffer.from(dados, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}

function lerCookie(req, nome) {
    for (const parte of (req.headers.cookie || '').split(';')) {
        const [chave, ...resto] = parte.trim().split('=');
        if (chave === nome) return resto.join('=');
    }
    return null;
}

// Considera "não configurada" se estiver vazia ou ainda com o texto de exemplo do .env.example
const senhaConfigurada = () => {
    const s = process.env.ADMIN_SENHA;
    return Boolean(s) && !s.toLowerCase().startsWith('troque-por');
};

function senhaCorreta(informada) {
    const hash = (t) => crypto.createHash('sha256').update(t).digest();
    return crypto.timingSafeEqual(hash(informada), hash(process.env.ADMIN_SENHA || ''));
}

const logado = (req) => tokenValido(lerCookie(req, 'admin'));

function exigirAdminApi(req, res, next) {
    if (logado(req)) return next();
    res.status(401).json({ erro: 'Faça login para continuar.' });
}

function exigirAdminPagina(req, res, next) {
    if (req.path === '/login.html' || logado(req)) {
        if (req.path === '/') return res.redirect('/admin/dashboard.html');
        return next();
    }
    res.redirect('/admin/login.html');
}

// Bloqueia tentativas de adivinhar a senha: 5 erros = 15 minutos de espera.
const falhas = new Map();
const bloqueado = (ip) => { const f = falhas.get(ip); return Boolean(f && f.n >= 5 && f.ate > Date.now()); };
function registrarFalha(ip) {
    const f = falhas.get(ip);
    const n = f && f.ate > Date.now() ? f.n + 1 : 1;
    falhas.set(ip, { n, ate: Date.now() + 15 * 60 * 1000 });
}
const limparFalhas = (ip) => falhas.delete(ip);

module.exports = {
    criarToken, senhaConfigurada, senhaCorreta, exigirAdminApi, exigirAdminPagina,
    bloqueado, registrarFalha, limparFalhas, OITO_HORAS
};
