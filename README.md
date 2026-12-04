# Doce Encanto

Sistema de loja virtual e gerenciamento de encomendas da Doce Encanto.

## Como rodar no computador

```bash
npm install
npm run dev     # reinicia sozinho ao salvar (ou: npm start)
```

Abra http://localhost:3000

## Como publicar no Render (gratuito)

1. Crie um *Web Service* conectado a este repositório.
2. Build Command: `npm install`
3. Start Command: `npm start`

A porta é lida da variável `PORT` (o Render define sozinho).

## Estrutura

- `server.js`: liga o servidor
- `src/app.js`: configuração do Express e rotas da API
- `public/`: páginas, CSS, JS e imagens do site
- `public/css/style.css`: cores e fontes ficam nas variáveis do topo do arquivo
