// Dados usados enquanto ainda não existe o arquivo data/produtos.json.
// ATENÇÃO: os produtos abaixo são EXEMPLOS. Troque pelos reais no painel admin.

const SEM_FOTO = '/images/produtos/sem-foto.svg';

const produtos = [
    { id: 'brigadeiro-gourmet', nome: 'Brigadeiro gourmet', descricao: 'Brigadeiro cremoso de chocolate, enrolado em granulado.', precoCentavos: 350, categoria: 'Docinhos', imagem: SEM_FOTO, ativo: true },
    { id: 'beijinho', nome: 'Beijinho', descricao: 'Docinho de coco cremoso, finalizado com açúcar cristal.', precoCentavos: 300, categoria: 'Docinhos', imagem: SEM_FOTO, ativo: true },
    { id: 'brownie-de-chocolate', nome: 'Brownie de chocolate', descricao: 'Casquinha crocante, interior macio e pedaços de chocolate.', precoCentavos: 700, categoria: 'Para comer na hora', imagem: SEM_FOTO, ativo: true },
    { id: 'cookie-com-gotas', nome: 'Cookie com gotas de chocolate', descricao: 'Crocante por fora, macio por dentro.', precoCentavos: 600, categoria: 'Para comer na hora', imagem: SEM_FOTO, ativo: true },
    { id: 'fatia-bolo-cenoura', nome: 'Fatia de bolo de cenoura', descricao: 'Bolo fofinho com cobertura de chocolate.', precoCentavos: 600, categoria: 'Bolos', imagem: SEM_FOTO, ativo: true },
    { id: 'bolo-de-ninho-no-pote', nome: 'Bolo de ninho no pote', descricao: 'Bolo macio com creme de leite ninho, servido no potinho.', precoCentavos: 1200, categoria: 'Bolos', imagem: SEM_FOTO, ativo: true }
];

// Regras de retirada. Podem ser sobrescritas criando o arquivo data/config.json.
const config = {
    local: 'Na instituição (local a confirmar)',
    diasSemana: [3],                    // 0 = domingo ... 3 = quarta ... 6 = sábado
    inicio: '09:45',
    fim: '10:15',
    encerramento: { diasAntes: 1, hora: '18:00' },   // encomendas fecham na véspera, às 18h
    quantidadeOpcoes: 2,                // quantas datas aparecem para o cliente
    maxItensPorPedido: 30
};

// Serviços da página "Serviços". São EXEMPLOS: edite, apague ou crie outros no painel (Admin → Serviços).
const servicos = [
    { id: 'encomenda-antecipada', etiqueta: 'Pedido online', titulo: 'Encomenda antecipada', descricao: 'Escolha seus doces pelo site e envie a encomenda com antecedência, sem filas.', ordem: 1, ativo: true },
    { id: 'retirada-na-instituicao', etiqueta: 'Retirada presencial', titulo: 'Retirada na instituição', descricao: 'Retire seu pedido pessoalmente, no dia e no horário informados na hora de encomendar.', ordem: 2, ativo: true },
    { id: 'pagamento-na-retirada', etiqueta: 'Pagamento', titulo: 'Pagamento na retirada', descricao: 'Pague em dinheiro ou por Pix somente no momento em que receber seus doces.', ordem: 3, ativo: true }
];

// Informações da página "Contato". Começa vazio: só aparece no site o que a equipe preencher no painel.
// telefone e whatsapp ficam só com números (DDD + número); instagram fica sem o "@".
const contato = { telefone: '', whatsapp: '', email: '', instagram: '', horario: '', local: '' };

module.exports = { SEM_FOTO, produtos, config, servicos, contato };
