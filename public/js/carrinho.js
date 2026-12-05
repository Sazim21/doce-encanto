// Carrinho guardado no navegador (localStorage): { idDoProduto: quantidade }
const Carrinho = {
    chave: 'doceEncantoCarrinho',
    maxPorProduto: 20,

    ler() {
        try {
            const dados = JSON.parse(localStorage.getItem(this.chave));
            return dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
        } catch { return {}; }
    },

    salvar(itens) {
        try { localStorage.setItem(this.chave, JSON.stringify(itens)); } catch { /* armazenamento bloqueado */ }
        document.dispatchEvent(new Event('carrinho:mudou'));
    },

    definir(id, qtd) {
        const itens = this.ler();
        qtd = Math.min(this.maxPorProduto, Math.floor(qtd));
        if (qtd <= 0) delete itens[id]; else itens[id] = qtd;
        this.salvar(itens);
    },

    adicionar(id, qtd = 1) { this.definir(id, (this.ler()[id] || 0) + qtd); },
    remover(id) { this.definir(id, 0); },
    limpar() { this.salvar({}); },
    totalDeItens() { return Object.values(this.ler()).reduce((a, q) => a + q, 0); }
};

function atualizarIndicadoresDoCarrinho() {
    const n = Carrinho.totalDeItens();
    document.querySelectorAll('[data-carrinho-contagem]').forEach((e) => {
        e.textContent = n;
        e.hidden = n === 0;
    });
    const barra = document.getElementById('barra-carrinho');
    if (barra) {
        barra.hidden = n === 0;
        barra.textContent = `Ver carrinho (${n} ${n === 1 ? 'item' : 'itens'})`;
    }
}

document.addEventListener('carrinho:mudou', atualizarIndicadoresDoCarrinho);
document.addEventListener('DOMContentLoaded', atualizarIndicadoresDoCarrinho);
window.addEventListener('storage', atualizarIndicadoresDoCarrinho);   // outra aba mudou o carrinho
