# Albero di Famiglia

Árvore genealógica da família, com login, níveis de acesso e aprovação pelo dono.
O site fica no GitHub Pages e os dados no Supabase. **O código é público; os dados não:**
sem login e sem aprovação, o site não carrega nenhuma pessoa, foto ou contato.

## Como funciona o acesso

- Cada parente abre o site, cria a conta (e-mail e senha) e pede acesso dizendo quem é.
- O dono aprova em **Administração › Aprovações**, liga a conta a uma pessoa da árvore e escolhe o nível:
  - **Linha direta**: vê só os ascendentes e descendentes da pessoa ligada; cônjuges aparecem só com o nome.
  - **Ver tudo**: vê a árvore inteira, sem editar.
  - **Editor**: edita. Não apaga ninguém: a exclusão vira um pedido para o dono.
- Duas permissões à parte: **ver contatos** (e-mail, telefone e registros de pessoas vivas) e **enviar fotos**.
- Fotos enviadas por qualquer pessoa ficam escondidas até o dono aprovar (como principal ou na galeria).
  Quem envia pode marcar outras pessoas que aparecem na foto.
- Cada um pode **sugerir correção no próprio cadastro**; o dono aprova.
- Exclusões aprovadas vão para a **Lixeira**, de onde a pessoa pode ser restaurada.
- O **Histórico** mostra tudo o que foi gravado, por quem e quando, com o botão **Desfazer**.
- Os **avisos** de aniversário são de cada pessoa (ficam no aparelho dela).

Essas regras ficam **dentro do banco de dados** (funções e políticas do Supabase), não só na tela.
Mesmo quem souber mexer no navegador não consegue ver nem gravar além do que foi liberado.

## Instalação (uma vez)

### 1. Supabase
1. Em [supabase.com](https://supabase.com), crie um projeto (região **South America – São Paulo**).
   Guarde a senha do banco num lugar seguro.
2. Abra **SQL Editor › New query**, cole todo o arquivo [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Pode rodar de novo no futuro para atualizar: ele não apaga dados.
3. **Authentication › Sign In / Providers › Email**: deixe o e-mail ligado e **desligue “Confirm email”**.
   O servidor de e-mail que vem com o Supabase só entrega mensagens para a equipe do projeto,
   então os parentes não receberiam a confirmação. A segurança fica na sua aprovação de cada pedido.
   (Veja “Senha esquecida” abaixo para ligar um e-mail de verdade depois.)
4. **Authentication › URL Configuration**: em **Site URL** e em **Redirect URLs**, coloque o endereço do site
   (ex.: `https://marceloratto.github.io/albero-di-famiglia/`).
5. **Settings › API Keys**: copie a **Publishable key** (`sb_publishable_…`). O **Project URL** aparece no botão
   **Connect** do projeto (ex.: `https://abcd1234.supabase.co`).

### 2. Site
1. Edite o arquivo [`config.js`](config.js) aqui no GitHub e preencha `supabaseUrl` e `supabaseKey`
   com o Project URL e a **Publishable key**. Essa chave é pública por natureza.
   **Nunca** coloque a chave *secret* (ou *service_role*) neste repositório.
2. **Settings › Pages**: em *Build and deployment*, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Abra o site, clique em **Criar conta** e depois em **Sou o dono da árvore**.
   Só a primeira conta consegue fazer isso.

### 3. Dados
1. No site, menu **⋯ › Importar pacote, GEDCOM ou backup** e escolha o pacote `.zip` gerado pela versão anterior
   (lá em **⋯ › Exportar › Pacote para a versão nova**). Ele traz pessoas, famílias, fontes, contatos e fotos.
2. Mande o endereço do site para a família. Os pedidos aparecem em **Administração**.

### 4. Backup e avisos (recomendado)
Use o repositório privado `albero-di-famiglia-backup`: ele copia dados e fotos todo dia e abre um aviso
(que o GitHub manda por e-mail) quando há algo esperando sua aprovação. As instruções estão no README dele.

## Senha esquecida
Para o botão “Esqueci a senha” e a confirmação de e-mail funcionarem, ligue um e-mail próprio em
**Authentication › Emails › SMTP Settings** (por exemplo, uma conta do Gmail com “senha de app”, ou um serviço como o Brevo).
Enquanto isso não estiver ligado, quem esquecer a senha pode criar outra conta e você libera de novo.

## Plano gratuito do Supabase
O plano gratuito basta para a árvore, mas o Supabase pausa projetos que ficam uma semana sem uso.
O backup diário também usa o banco, o que ajuda a evitar a pausa. Se pausar, é só retomar no painel do Supabase.

## Estrutura
- `index.html`, `js/`, `img/`: o programa.
- `vendor/supabase.js`: biblioteca oficial do Supabase (supabase-js).
- `supabase/schema.sql`: tabelas, regras de acesso, fotos e histórico.
- `config.js`: endereço do projeto e chave pública.
