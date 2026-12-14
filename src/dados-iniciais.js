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

// Serviços exibidos na página "Serviços". Podem ser editados no painel admin.
const servicos = [
    { id: 'encomendas-pelo-site', titulo: 'Encomendas pelo site', descricao: 'Escolha seus doces no cardápio, monte o carrinho e faça a encomenda com antecedência, de onde estiver.', icone: '🛒', ativo: true },
    { id: 'retirada-na-instituicao', titulo: 'Retirada na instituição', descricao: 'Retire seu pedido pessoalmente, no dia e no horário de retirada escolhidos na encomenda.', icone: '📍', ativo: true },
    { id: 'pagamento-na-retirada', titulo: 'Pagamento na retirada', descricao: 'Pague em dinheiro ou por Pix na hora de receber o pedido, sem cobrança antecipada.', icone: '💳', ativo: true }
];

// Informações da página "Contato". Começa vazio: preencha pelo painel admin (Admin → Contato).
const contato = { telefone: '', whatsapp: '', email: '', endereco: '', horario: '', extras: [] };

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

module.exports = { SEM_FOTO, produtos, servicos, contato, config };
