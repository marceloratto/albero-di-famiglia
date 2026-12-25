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
Use o repositório privado `albero-di-famiglia-backup`: ele copia dados, fotos e documentos toda semana, abre um aviso
(que o GitHub manda por e-mail) quando há algo esperando sua aprovação e envia os avisos de aniversário
para os celulares. As instruções estão no README dele.

## Avisos de aniversário no celular
Cada pessoa escolhe, na aba **Avisos** (ou no menu **⋯ › Avisos de aniversário**), de quem quer ser lembrada,
os tipos de aviso e o horário. As escolhas ficam na conta dela e valem em todos os aparelhos.

Para receber as notificações, cada um toca em **Receber avisos neste aparelho** e depois em **Permitir**:
- **Android e computador:** direto no navegador (Chrome, Edge, Firefox).
- **iPhone/iPad (iOS 16.4 ou mais novo):** primeiro, no Safari, **Compartilhar › Adicionar à Tela de Início**;
  depois abra pelo ícone novo, entre com e-mail e senha e toque no botão na aba Avisos.

O envio sai do repositório de backup (fluxo **Avisos no celular**), nos horários que dá para escolher (de 6h a 12h, 14h, 16h, 18h e 20h de Brasília);
cada pessoa recebe uma vez por dia, a partir do horário que escolheu.

## Documentos, lembranças e fotos de grupo
- **Documentos:** cada pessoa tem uma parte "Documentos" para guardar certidões (PDF ou foto, até 10 MB).
  Os de quem já faleceu (ou nasceu há mais de 110 anos) aparecem para todos que veem a pessoa; os de pessoas
  vivas, só para você, para quem pode ver contatos e para a própria pessoa. O que os parentes enviam passa pela sua aprovação.
- **Linha da cidadania** (aba Cidadania): a linha do antepassado estrangeiro até a pessoa escolhida, com as
  certidões de nascimento, casamento e óbito de cada geração e o que falta. Dá para imprimir a lista.
- **Histórias e lembranças:** qualquer pessoa com acesso escreve; as de quem não é editor passam pela sua aprovação.
- **Rostos nas fotos:** na foto, "Marcar quem está na foto" e tocar no rosto de cada um. A foto aparece também
  para quem foi marcado ("Aparece também em"), e você pode copiá-la para a galeria dessas pessoas.
- **Hoje na família:** ao abrir o programa, os aniversários do dia, com botão para mandar parabéns pelo WhatsApp.
- **Livro da família** (menu ⋯): descendentes de uma pessoa, geração por geração, com fotos e lembranças,
  para imprimir ou salvar em PDF.
- **Convidar pelo WhatsApp** (Administração › Pessoas com acesso): mensagem pronta com o link e o passo a passo.
- **Telefones:** ficam guardados só para você e para quem você marcar como **administrador** (Pessoas com acesso ›
  Alterar). Em Administração › Telefones dá para buscar quem da árvore está nos contatos do celular (arquivo .vcf ou .csv
  exportado da agenda; no Android, também direto da agenda) e conferir antes de guardar. O arquivo é lido no aparelho e não é enviado.
- **Parabéns pelo WhatsApp:** no dia, o quadro "Hoje na família" e a notificação abrem uma mensagem curta, com o nome
  (ou apelido) e o parentesco quando faz sentido ("tia Izabel", "mãe", "vó"). Dá para trocar de mensagem ou editar antes de mandar.
- **Desfazer por engano:** depois de desfazer, o aviso na tela tem o botão **Refazer**. No Histórico, o que foi desfeito também pode ser refeito.

## Atualizações do programa
Quando uma atualização mexer no banco (o arquivo `supabase/schema.sql` muda), abra o Supabase ›
**SQL Editor › New query**, cole o arquivo inteiro de novo e clique em **Run**. Pode rodar quantas vezes quiser:
ele só cria o que falta e não apaga dados.

## Senha esquecida
Para o botão “Esqueci a senha” e a confirmação de e-mail funcionarem, ligue um e-mail próprio em
**Authentication › Emails › SMTP Settings** (por exemplo, uma conta do Gmail com “senha de app”, ou um serviço como o Brevo).
Enquanto isso não estiver ligado, quem esquecer a senha pode criar outra conta e você libera de novo.

## Plano gratuito do Supabase
O plano gratuito basta para a árvore, mas o Supabase pausa projetos que ficam uma semana sem uso.
A conferência diária do backup e o envio dos avisos também usam o banco, o que ajuda a evitar a pausa. Se pausar, é só retomar no painel do Supabase.

## Estrutura
- `index.html`, `js/`, `img/`: o programa.
- `vendor/supabase.js`: biblioteca oficial do Supabase (supabase-js).
- `supabase/schema.sql`: tabelas, regras de acesso, fotos, histórico e avisos.
- `sw.js` e `manifest.webmanifest`: recebem as notificações e permitem pôr o programa na tela de início.
- `config.js`: endereço do projeto e chave pública.
