# Doce Encanto

Loja virtual e controle de encomendas da Doce Encanto. O cliente escolhe os doces,
informa nome, turma/setor e telefone, e paga **na retirada** (dinheiro ou Pix).

## Como rodar no computador

```bash
npm install
npm run senha            # pergunta a senha do admin e cria o arquivo .env (rode de novo para trocar)
npm run dev              # reinicia sozinho ao salvar (ou: npm start)
```

- Site: http://localhost:3000
- Painel da equipe: http://localhost:3000/admin/login.html (a senha é a que você digitou no `npm run senha`)
- **Nunca escreva a senha no `.env.example`** (ele vai para o GitHub). A senha real fica só no `.env`, que o Git ignora.
- Testes automáticos: `npm test`

## Como funciona

- **Cardápio:** os produtos vêm de `/api/produtos`. Edite pelo painel (Admin → Produtos).
  Enquanto não houver produtos salvos, aparecem os **produtos de exemplo** de `src/dados-iniciais.js`.
- **Fotos:** coloque o arquivo em `public/images/produtos/` e informe `/images/produtos/arquivo.jpg` no painel.
- **Retirada:** dias e horários ficam em `src/dados-iniciais.js` (`config`): hoje, quartas das 09:45 às 10:15,
  com encomendas fechando na véspera às 18h. Ajuste lá (dia da semana, horário, local, prazo).
- **Pedidos:** salvos em `data/pedidos.json` (ignorado pelo Git). Status: novo → confirmado → pronto → retirado.
- **Segurança:** preços e totais são calculados no servidor; o admin usa senha + cookie assinado.

## Publicar no Render (gratuito)

1. Crie um *Web Service* ligado a este repositório.
2. Build Command: `npm install` · Start Command: `npm start`
3. Em *Environment*, crie `ADMIN_SENHA` e `SESSAO_SEGREDO` (o `.env` não vai para o GitHub).

> **Importante:** no plano gratuito o disco do Render é apagado a cada novo deploy ou reinício,
> então `data/` pode ser perdido. Próximo passo do projeto: guardar produtos e pedidos em um banco
> (Supabase/PostgreSQL). O site também "dorme" quando fica parado e o primeiro acesso demora cerca de 1 minuto.

## Estrutura

- `server.js` liga o servidor · `src/app.js` monta o Express
- `src/rotas/publico.js` (cardápio, retiradas, pedidos) · `src/rotas/admin.js` (painel)
- `src/store.js` (arquivos JSON) · `src/auth.js` (login) · `src/retiradas.js` (datas)
- `public/` páginas, CSS, JS e imagens · `public/css/style.css` tem as cores do logo nas variáveis do topo
