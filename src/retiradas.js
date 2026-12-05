// Calcula as próximas datas de retirada disponíveis (fuso de São Paulo, UTC-3).
const FUSO = 'America/Sao_Paulo';

const hojeSP = (agora) => agora.toLocaleDateString('en-CA', { timeZone: FUSO });   // AAAA-MM-DD

function somarDias(ymd, n) {
    const d = new Date(`${ymd}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

const diaDaSemana = (ymd) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

function rotulo(ymd) {
    return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
        .format(new Date(`${ymd}T12:00:00Z`));
}

function opcoes(cfg, agora = new Date()) {
    const hoje = hojeSP(agora);
    const lista = [];
    for (let i = 0; i <= 42 && lista.length < cfg.quantidadeOpcoes; i++) {
        const data = somarDias(hoje, i);
        if (!cfg.diasSemana.includes(diaDaSemana(data))) continue;
        const dia = somarDias(data, -cfg.encerramento.diasAntes);
        const encerraEm = new Date(`${dia}T${cfg.encerramento.hora}:00-03:00`);
        if (encerraEm <= agora) continue;
        lista.push({ data, rotulo: rotulo(data), inicio: cfg.inicio, fim: cfg.fim, local: cfg.local, encerraEm: encerraEm.toISOString() });
    }
    return lista;
}

module.exports = { opcoes };
