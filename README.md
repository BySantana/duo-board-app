# DuoBoard

Web app para uma dupla de desenvolvedores organizar tarefas, horas, reuniões e a capacidade da
semana. SPA em Vite + React 19 + TypeScript (TanStack Router e Query, Tailwind v4, shadcn/ui)
que consome a API DuoBoard (.NET), hospedada à parte.

## Como rodar

1. `npm install`
2. Copie `.env.example` para `.env` e ajuste `VITE_API_URL` (base da API, com `/api/v1`).
3. `npm run dev` abre em `http://localhost:5173`. Essa origem precisa estar liberada no CORS da
   API (`Cors__AllowedOrigins`).

Outros comandos: `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`.

## Rodar sem a API (mock)

`npm run dev:mock` liga uma API falsa no navegador (MSW, dados em `localStorage`), útil para
desenvolver e testar previews. Logins de teste: `titular@duoboard.test` ou
`parceiro@duoboard.test`, senha `duoboard`. Para zerar os dados, apague a chave
`duoboard.mock.db` do `localStorage`. O mock não entra no build de produção.

## Atalhos

`Ctrl K` (ou `⌘ K`) abre a busca de tarefas e ações. `L` lança horas, `T` inicia/para o timer,
`N` cria tarefa, `G` + `S/T/H/R/E/P` navega e `?` mostra a lista. Os de uma tecla não valem
enquanto você digita num campo.

## Deploy (Azure Storage, site estático)

Passo a passo completo em [DEPLOY.md](DEPLOY.md). Resumo: cada push na `main` roda
`.github/workflows/deploy.yml` (lint, testes, build com `VITE_API_URL` e upload do `dist` para o
container `$web` da Storage Account). A CSP vai como `<meta>` no `index.html`, montada no build a
partir da origem de `VITE_API_URL`.

Ícones: a arte original fica em `branding/icon.png`. Depois de trocá-la, rode
`powershell -ExecutionPolicy Bypass -File scripts/generate-icons.ps1` para regerar favicon, logo e
ícones do PWA em `public/` (usa o System.Drawing do Windows).
