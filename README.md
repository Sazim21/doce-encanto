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
- Testes automáticos: `npm test` (usam arquivos temporários; nunca mexem no seu banco real)

## Como funciona

- **Cardápio:** os produtos vêm de `/api/produtos`. Edite pelo painel (Admin → Produtos).
  Enquanto não houver produtos salvos, aparecem os **produtos de exemplo** de `src/dados-iniciais.js`.
- **Serviços e Contato:** a página pública *Serviços* e os cartões da página *Contato* vêm do banco e são
  editados em **Admin → Serviços** (cadastrar, editar, ocultar, reordenar e excluir) e **Admin → Contato**
  (telefone, WhatsApp, e-mail, endereço, horário e informações extras). Salvou, já aparece no site.
- **Fotos:** coloque o arquivo em `public/images/produtos/` e informe `/images/produtos/arquivo.jpg` no painel.
- **Retirada:** dias e horários ficam em `src/dados-iniciais.js` (`config`): hoje, quartas das 09:45 às 10:15,
  com encomendas fechando na véspera às 18h. Ajuste lá (dia da semana, horário, local, prazo).
- **Pedidos:** salvos no banco (ou em `data/pedidos.json` no modo arquivos). Status: novo → confirmado → pronto → retirado.
- **Segurança:** preços e totais são calculados no servidor; o admin usa senha + cookie assinado.

## Banco de dados (Supabase)

Com `DATABASE_URL` definida, pedidos, produtos e configurações ficam no PostgreSQL do Supabase
(a tabela `documentos` é criada sozinha na primeira vez). Sem ela, o sistema usa arquivos em `data/`
(só para testar no computador).

1. No Supabase, crie um projeto (região South America / São Paulo) e guarde a senha do banco.
2. Clique em **Connect** > **Session pooler** e copie a string. Use a *Session pooler*: a conexão
   direta não funciona no Render.
3. No terminal do projeto: `npm run banco`, cole a string (já com a senha no lugar de `[YOUR-PASSWORD]`).
   O comando testa a conexão e só salva no `.env` se funcionar.
4. `npm run dev`: o log mostra "dados em: banco". Também aparece em `/api/status`.

Dica: use uma senha de banco só com letras e números, para não precisar codificar símbolos na string.

## Publicar no Render (gratuito)

1. Crie um *Web Service* ligado a este repositório.
2. Build Command: `npm install` · Start Command: `npm start`
3. Em *Environment*, cadastre `ADMIN_SENHA`, `SESSAO_SEGREDO` e `DATABASE_URL` (o `.env` não vai para o GitHub).
4. Depois do deploy, abra `/api/status`: deve mostrar `"armazenamento":"banco"`.

> O site gratuito "dorme" quando fica parado e o primeiro acesso demora cerca de 1 minuto.
> Projetos gratuitos do Supabase também podem ser pausados após um período sem uso: confira o prazo no painel.

## Estrutura

- `server.js` liga o servidor · `src/app.js` monta o Express
- `src/rotas/publico.js` (cardápio, retiradas, pedidos) · `src/rotas/admin.js` (painel)
- `src/store.js` (banco PostgreSQL ou arquivos JSON) · `src/auth.js` (login) · `src/retiradas.js` (datas)
- `public/` páginas, CSS, JS e imagens · `public/css/style.css` tem as cores do logo nas variáveis do topo

## Se o deploy no Render falhar ("Exited with status 1")

Abra **Logs** do serviço e procure o bloco "Não foi possível conectar ao banco de dados". Ele mostra
o detalhe do erro, o servidor tentado (sem a senha) e uma dica. Causas mais comuns: string da conexão
direta em vez da *Session pooler*, senha do banco diferente da que está na `DATABASE_URL`, projeto do
Supabase pausado, ou valor colado no Render com aspas ou com `DATABASE_URL=` na frente.
