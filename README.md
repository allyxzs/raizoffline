# 🌱 Raiz Offline

> Educação que se planta mesmo sem internet.

**Raiz Offline** é um app web progressivo (PWA) de estudo que funciona **100% offline** desde o primeiro acesso. O aluno baixa o módulo uma vez, quando tem internet, e depois estuda sem conexão. Progresso, respostas e tempo de estudo ficam salvos no aparelho e são **sincronizados automaticamente** quando a internet volta.

## O problema

Escolas rurais, comunidades ribeirinhas, assentamentos e periferias com internet intermitente ou cara não conseguem usar as plataformas de estudo atuais: alunos perdem progresso, professores não acompanham e o conteúdo não abre. É exclusão digital disfarçada de "educação digital".

## O que o MVP já faz

| Funcionalidade | Offline | Status |
|---|---|---|
| Quizzes (múltipla escolha + verdadeiro/falso) com feedback imediato | ✅ | Pronto |
| Leituras + flashcards | ✅ | Pronto |
| Download seletivo de módulos e "Libere espaço" (baixa e some) | ✅ | Pronto |
| Progresso local: quizzes, acertos, tempo, pontos, sequência de dias | ✅ | Pronto |
| Gamificação simples (pontos e conquistas) | ✅ | Pronto |
| Sincronização automática (fila + Background Sync + evento `online`) | — | Pronto |
| Ranking da turma | ✅ último sync | Pronto |
| Painel do professor (progresso da turma) | — | Básico (`/professor.html`) |
| Vídeos leves (480p) | ✅ | Próximo passo |
| Criar/editar quizzes (modo professor) | — | Pós-MVP |

**Conteúdo incluído:** Matemática Básica 6º ano: 10 quizzes e 3 leituras com flashcards.

## Como funciona

- **Service Worker** guarda o "casco" do app (HTML, CSS, JS, ícones) para abrir sem internet.
- **IndexedDB** guarda os módulos baixados, o histórico de tentativas e a **fila de sincronização**.
- Cada resultado de quiz vira um evento com `uid` único; o servidor ignora duplicados, então reenviar é seguro.
- Sem frameworks e sem etapa de build: interface leve, pensada para celulares antigos.

## Estrutura

```
public/                 App (PWA)
  index.html, sw.js, manifest.webmanifest
  js/    app.js (telas) · db.js (IndexedDB) · sync.js (fila e sincronização)
  css/   style.css (tema claro/escuro, botões grandes)
  data/  modulos.json (catálogo) · conteudo/ (um arquivo por módulo)
  professor.html        Painel simples da turma
server.js               Servidor sem dependências (serve o app + API de sync)
```

## Rodando localmente

Requer Node.js 18+ (nenhuma dependência para instalar):

```bash
npm start
# abra http://localhost:3000
```

Para testar o modo offline: abra o app, baixe o módulo, depois desligue a rede (DevTools → Network → Offline) e continue estudando. Ao religar, o status volta para "Online" e a fila é enviada.

> O Service Worker exige HTTPS em produção (`localhost` é exceção).

## Criando novos módulos

1. Copie `public/data/conteudo/matematica-6.json` e edite o conteúdo (`leituras` e `quizzes`).
2. Registre o módulo em `public/data/modulos.json`.
3. Tipos de questão: `"mc"` (campo `o` com opções e `c` com o índice certo) e `"vf"` (`c` verdadeiro/falso). Cada questão tem uma explicação em `e`.

## Roadmap

- Mais matérias e anos escolares
- Vídeos comprimidos (H.264, ≤480p) baixados sob demanda
- Missões diárias offline
- Resumo de progresso via WhatsApp ao sincronizar
- Modo professor completo (criar/editar quizzes) com Supabase ou Firebase
- Versão para tablets escolares

## Licença

MIT
