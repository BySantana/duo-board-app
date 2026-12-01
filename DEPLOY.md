# Deploy no Azure Storage (site estático)

O front é um site estático, só HTML, JS, CSS e imagens, servido por uma **Storage Account em
Brazil South**, a mesma região da API.

> Por que não Static Web Apps: a assinatura Azure for Students só permite criar recursos em
> North Central US, Brazil South, Chile Central, France Central e Italy North, e o Static Web
> Apps não existe em nenhuma delas.

Como o front vai ao ar: o código fica num repositório no GitHub, e cada push na
`main` roda o workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). O workflow
faz o seguinte:

1. Instala as dependências.
2. Roda o lint e os testes.
3. Gera o build com a URL da API.
4. Envia a pasta `dist` para o Storage.

**Custo:** o site tem poucos MB, então fica em centavos por mês, pagos com os créditos de
estudante.

**Tempo:** 20 a 30 minutos na primeira vez.

## Antes de começar

- Conta no GitHub e acesso ao portal do Azure, na mesma assinatura da API.
- URL da API de produção, com `/api/v1` (ex.: `https://<sua-api>/api/v1`).
- Permissão para editar as variáveis de ambiente do Container App da API.

---

## 1. Subir o código para o GitHub

1. Em <https://github.com/new>, crie o repositório `duoboard-app`:
   - Escolha **Public** ou **Private**. O código não tem segredos; tokens e URLs ficam nas
     configurações do GitHub.
   - **Não** marque README, .gitignore nem licença, porque o repositório já tem esses arquivos.
2. No terminal, dentro da pasta do projeto, troque `SEU-USUARIO` pelo seu usuário e rode:

   ```powershell
   git remote add origin https://github.com/SEU-USUARIO/duoboard-app.git
   ```

   ```powershell
   git push -u origin main
   ```

O workflow vai rodar nesse push e **falhar**, porque ainda faltam o secret e a variável. É
esperado; ele roda de novo no passo 5.

## 2. Criar a Storage Account

1. No [portal do Azure](https://portal.azure.com), busque **Contas de armazenamento** e clique em
   **Criar**.
2. Preencha a aba **Básico**:

   | Campo | Valor |
   |---|---|
   | Assinatura | a mesma da API |
   | Grupo de recursos | `duoboard-rg`, o mesmo da API |
   | Nome da conta de armazenamento | ex.: `duoboardweb`. Use de 3 a 24 caracteres, só letras minúsculas e números. O nome é único no Azure inteiro; se estiver em uso, acrescente algo, como `duoboardweb01` |
   | Região | **Brazil South** |
   | Serviço primário | Armazenamento de Blobs do Azure (se o portal perguntar) |
   | Desempenho | **Standard** |
   | Redundância | **LRS** (armazenamento com redundância local), o mais barato e suficiente para o caso |

3. Nas outras abas, mantenha o padrão. Confira só, em **Avançado**, que
   **Habilitar o acesso à chave da conta de armazenamento** está ligado. O deploy usa essa chave.
4. Clique em **Revisar + criar** e depois em **Criar**. Leva cerca de 1 minuto.

Use essa conta **só para o site**. Assim, a chave que vai para o GitHub não dá acesso a mais nada.

## 3. Ligar o site estático

1. Abra a conta criada e vá em **Gerenciamento de dados › Site estático**.
2. Preencha:

   | Campo | Valor |
   |---|---|
   | Site estático | **Habilitado** |
   | Nome do documento de índice | `index.html` |
   | Caminho do documento de erro | `index.html` |

   O documento de erro igual ao de índice faz o F5 em páginas internas, como `/tarefas`,
   funcionar.
3. Clique em **Salvar**.
4. Copie o **Ponto de extremidade primário**, que tem o formato
   `https://duoboardweb.z15.web.core.windows.net/`. É a URL do site.

## 4. Copiar a cadeia de conexão

1. Na conta, vá em **Segurança + rede › Chaves de acesso**.
2. Em **key1**, clique em **Mostrar** ao lado de **Cadeia de conexão** e copie.

A cadeia de conexão é uma senha. Não cole em arquivo do projeto nem em chat; ela só vai para o
GitHub, no próximo passo.

## 5. Configurar o GitHub

No repositório, abra **Settings › Secrets and variables › Actions**.

1. Na aba **Secrets**, clique em **New repository secret**:
   - Nome: `AZURE_STORAGE_CONNECTION_STRING`
   - Valor: a cadeia de conexão do passo 4
2. Na aba **Variables**, clique em **New repository variable**:
   - Nome: `VITE_API_URL`
   - Valor: a URL da API de produção, com `/api/v1` e sem barra no fim
3. Rode o deploy: em **Actions › Deploy**, clique em **Run workflow** e escolha a branch `main`.

A execução leva de 2 a 4 minutos. Quando ficar verde, o site está no ar.

Se abrir agora, a tela de login aparece, mas o login ainda dá **"Sem conexão com o servidor"**. O
CORS da API ainda não conhece o endereço do site; o próximo passo resolve isso.

## 6. Liberar o site no CORS da API

1. No portal, abra o **Container App** `duoboard-app`.
2. Vá em **Aplicativo › Contêineres** (*Application › Containers*) e clique em
   **Editar e implantar**.
3. Selecione o contêiner e abra a aba **Variáveis de ambiente**.
4. Crie ou edite esta variável:

   | Nome | Valor |
   |---|---|
   | `Cors__AllowedOrigins` | `http://localhost:5173,https://duoboardweb.z15.web.core.windows.net` |

   O nome e o valor precisam seguir algumas regras:
   - Use a URL do passo 3 **sem a barra do fim**. O portal mostra a URL com barra, e com ela o
     CORS não reconhece a origem.
   - **O nome tem dois sublinhados** entre `Cors` e `AllowedOrigins`. Com um sublinhado só
     (`Cors_AllowedOrigins`), a API ignora a variável. Maiúsculas e minúsculas não importam.
   - As origens vão separadas por vírgula, sem espaço.
   - Manter o `localhost:5173` deixa o `npm run dev` funcionando contra a API de produção.
5. Clique em **Salvar** e depois em **Criar**.

O Azure sobe uma nova revisão da API, o que leva cerca de 1 minuto. Se uma origem estiver com
formato inválido, a API não sobe. Nesse caso, a revisão aparece com falha em **Revisões**.

## 7. Conferir

Abra a URL do site e confira:

- [ ] O login funciona. A primeira entrada pode mostrar "Acordando o servidor…"; é a API saindo
      do modo de economia.
- [ ] Abrir **Tarefas** e apertar F5 mantém você na página.
- [ ] Lançar 1 minuto e apagar funciona.
- [ ] O console do navegador (F12) não mostra erro de **CORS** nem de **Content Security Policy**.
- [ ] O app instala no celular:
  - Android/Chrome: menu ⋮ › **Instalar app**.
  - iPhone/Safari: **Compartilhar › Adicionar à Tela de Início**.

Passe a URL para a outra pessoa da dupla. Não há cadastro: o login é o que já existe na API.

---

## Depois do primeiro deploy

- **Atualizar o site:** `git push` na `main`. Se o lint ou os testes falharem, nada é enviado e o
  site continua na versão anterior.
- **Versão nova no app instalado:** o PWA se atualiza sozinho na abertura seguinte. Se não
  atualizar, feche todas as abas ou o app e abra de novo.
- **A API mudou de endereço:** atualize a variável `VITE_API_URL` no GitHub e rode o deploy. A CSP
  é montada no build a partir dessa URL, então não há outro arquivo para editar.
- **A chave vazou:**
  1. Em **Chaves de acesso**, gire a key1.
  2. Atualize o secret no GitHub com a cadeia de conexão nova.
- **Arquivos antigos:** os arquivos de versões anteriores ficam em `$web/assets`, para que abas
  abertas na versão antiga continuem carregando. Ocupam poucos MB. Se um dia quiser limpar, apague
  o conteúdo de `$web` em **Armazenamento de dados › Contêineres** e rode o deploy de novo.

## Diferenças em relação ao Static Web Apps

O Storage serve arquivos e não permite configurar os headers da resposta. Por isso:

- **Headers de segurança:** a CSP e a política de referrer vão como `<meta>` no `index.html`,
  geradas pelo build (`vite.config.ts`). A CSP continua limitando de onde o app carrega scripts e
  para onde ele pode se conectar.
- **O que se perde:** `frame-ancestors` (impedir que outro site embuta o app), `nosniff` e
  `Permissions-Policy`, que não funcionam por `<meta>`. Para um app de 2 pessoas, sem dados de
  clientes, o risco é baixo.
- **Páginas internas:** ao recarregar uma página interna, o servidor responde com o `index.html`,
  mas com status 404. A pessoa não percebe, e depois que o PWA está instalado ele mesmo resolve
  essas páginas.
- **Domínio próprio com HTTPS:** exige colocar o Azure Front Door na frente, que é pago. O
  endereço `*.web.core.windows.net` já tem HTTPS.
- **Previews de PR:** não existem. Teste mudanças com `npm run dev:mock` antes do push.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Workflow falha com "VITE_API_URL não definida" | A variável não existe ou foi criada como *secret* | Crie-a na aba **Variables** (passo 5) |
| Workflow falha com "AZURE_STORAGE_CONNECTION_STRING não definido" ou erro de autenticação | O secret está ausente, com nome errado ou com chave girada | Copie a cadeia de conexão de novo (passo 4) e atualize o secret |
| Workflow falha com erro sobre `$web` | O site estático não foi habilitado | Passo 3 |
| "Sem conexão com o servidor" e, no console, *blocked by CORS policy* | A origem do site não está no CORS | Passo 6: confira a ausência de barra no fim e os dois sublinhados |
| "Sem conexão com o servidor" e, no console, *Refused to connect… Content Security Policy* | O build saiu com outra `VITE_API_URL` | Corrija a variável no GitHub e rode o deploy |
| Página em branco | O build foi feito sem `VITE_API_URL` ou falhou no meio | Veja o log da última execução em **Actions** |
| Login fica muito tempo em "Acordando o servidor…" | A API está parada ou falhou ao subir | Veja as **Revisões** e os logs do Container App |
