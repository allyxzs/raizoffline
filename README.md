# 🌱 Raiz Offline

> Educação que se planta mesmo sem internet.

![versão 1.0.0](https://img.shields.io/badge/vers%C3%A3o-1.0.0-2f6b3a)
![Node 18+](https://img.shields.io/badge/Node-18%2B-339933)
![PWA 100% offline](https://img.shields.io/badge/PWA-100%25_offline-2f6b3a)
![testes 19 passando](https://img.shields.io/badge/testes-19_passando-2f8f4e)
![licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

**Raiz Offline** é um app web progressivo (PWA) de estudo que funciona **100% offline**. O aluno baixa o módulo uma vez, quando tem internet, e depois estuda sem conexão: leituras, flashcards e quizzes com feedback imediato. Progresso, respostas e tempo de estudo ficam salvos no aparelho e são **sincronizados automaticamente** quando a internet volta. Sem frameworks, sem etapa de build e sem dependências — pensado para celulares antigos e conexão intermitente.

**▶️ Vitrine pública:** https://allyxzs.github.io/raizoffline/ — dá para baixar os módulos e estudar de verdade. A vitrine é só o app (hospedagem estática, sem servidor), então a sincronização e o ranking da turma funcionam apenas com o servidor próprio abaixo; na vitrine o app avisa isso e guarda tudo no aparelho.

![Demonstração do Raiz Offline](assets/demo.gif)

## O problema

Escolas rurais, comunidades ribeirinhas, assentamentos e periferias com internet intermitente ou cara não conseguem usar as plataformas de estudo atuais: alunos perdem progresso, professores não acompanham e o conteúdo não abre. É exclusão digital disfarçada de "educação digital".

## O que faz

| Funcionalidade | Offline | Status |
|---|---|---|
| Quizzes (múltipla escolha + verdadeiro/falso) com feedback e explicação | ✅ | Pronto |
| Leituras + flashcards que viram ao tocar | ✅ | Pronto |
| Download seletivo de módulos e "Liberar espaço" | ✅ | Pronto |
| **Missão do dia** (determinística por data, progresso só do dia) | ✅ | Novo na 1.0.0 |
| Progresso local: quizzes, acertos, tempo, pontos, sequência de dias | ✅ | Pronto |
| Gamificação simples (pontos e conquistas) | ✅ | Pronto |
| **Backup exportável/importável** do progresso (JSON, sem duplicar) | ✅ | Novo na 1.0.0 |
| Sincronização automática (fila + Background Sync + evento `online`) | — | Pronto (servidor próprio) |
| Ranking da turma (último sync fica no aparelho) | ✅ último sync | Pronto |
| Painel do professor com resumo da turma (`professor.html`) | — | Pronto (servidor próprio) |
| Vídeos leves (480p) | ✅ | Próximo passo |
| Criar/editar quizzes (modo professor) | — | Pós-MVP |

**Conteúdo incluído:** Matemática Básica 6º ano (10 quizzes, 3 leituras com flashcards) e **Português 6º ano** (8 quizzes, 3 leituras — novo na 1.0.0).

| Início e missão do dia | Módulo | Leitura e flashcards |
|---|---|---|
| ![Início](assets/01-inicio.png) | ![Módulo](assets/02-modulo.png) | ![Leitura](assets/03-leitura.png) |

| Quiz | Feedback com explicação | Resultado |
|---|---|---|
| ![Quiz](assets/04-quiz.png) | ![Feedback](assets/05-feedback.png) | ![Resultado](assets/06-resultado.png) |

| Meu progresso | Painel do professor |
|---|---|
| ![Progresso](assets/07-progresso.png) | ![Professor](assets/08-professor.png) |

## Como funciona

- **Service Worker** guarda o "casco" do app (HTML, CSS, JS, ícones) para abrir sem internet. Todos os caminhos são relativos, então o app funciona na raiz do domínio e sob subpath (como `/raizoffline/` no GitHub Pages), com o escopo do service worker acompanhando a pasta.
- **IndexedDB** guarda os módulos baixados, o histórico de tentativas e a **fila de sincronização**.
- Cada resultado de quiz vira um evento com `uid` único; o servidor ignora duplicados (inclusive dentro do mesmo lote), então reenviar é seguro. Eventos inválidos são ignorados e contados na resposta (`aceitos`/`duplicados`/`ignorados`), nunca envenenam o ranking.
- O servidor valida aluno e eventos, normaliza o código da turma (maiúsculas), grava `dados.json` de forma atômica e responde 400/413 para pedidos malformados sem cair.
- Interface leve, botões grandes, tema claro/escuro conforme o aparelho.

## Estrutura

```
public/                 App (PWA)
  index.html, professor.html, sw.js, manifest.webmanifest
  js/    app.js (telas) · db.js (IndexedDB) · sync.js (fila e sincronização)
         regras.js (missão do dia, sequência, validação — puro e testável)
  css/   style.css (tema claro/escuro, botões grandes)
  data/  modulos.json (catálogo) · conteudo/ (um arquivo por módulo)
server.js               Servidor sem dependências (serve o app + API de sync)
test/                   Testes com o runner nativo do Node (node --test)
assets/                 Capturas reais do app (GIF + prints)
```

## Rodando localmente

Requer Node.js 18+ (nenhuma dependência para instalar):

```bash
npm start
# abra http://localhost:3000  (professor: http://localhost:3000/professor.html)
```

Variáveis opcionais: `PORT` (padrão 3000) e `RAIZ_DADOS` (arquivo de eventos, padrão `./dados.json`).

Para testar o modo offline: abra o app, baixe um módulo, depois desligue a rede (DevTools → Network → Offline), recarregue e continue estudando. Ao religar, o status volta para "Online" e a fila é enviada.

> O Service Worker exige HTTPS em produção (`localhost` é exceção).

## Testes

```bash
npm test   # 19 testes: API de sync/ranking, regras, conteúdo e subpath
```

## Criando novos módulos

1. Copie `public/data/conteudo/matematica-6.json` e edite o conteúdo (`leituras` e `quizzes`).
2. Registre o módulo em `public/data/modulos.json` (o `id` precisa bater com o do arquivo; `npm test` confere).
3. Tipos de questão: `"mc"` (campo `o` com opções e `c` com o índice certo) e `"vf"` (`c` verdadeiro/falso). Cada questão tem uma explicação em `e`.

## Limites honestos

- A **vitrine no GitHub Pages não tem servidor**: estudar funciona 100%, mas sincronização, ranking e painel do professor só funcionam com o `server.js` rodando em algum lugar acessível aos alunos. Na vitrine, o app guarda a fila no aparelho e avisa que não há servidor — nada é fingido como sincronizado.
- O servidor guarda os eventos num único `dados.json` (escrita atômica, sem banco de dados): ótimo para uma escola/turma, não é uma arquitetura para milhares de alunos simultâneos.
- Não há contas nem senhas: o aluno é identificado por um id gerado no aparelho + código da turma. Quem tiver o código da turma consegue ver o ranking dela no painel do professor — trate o código como segredo simples da turma.
- Pontos e acertos são validados quanto ao formato (não dá para mandar 9999 acertos em 2 questões), mas um aluno técnico ainda poderia forjar eventos plausíveis. Para uso escolar real, o próximo passo seria autenticação.
- O backup exportado inclui nome, turma, tentativas e módulos baixados: guarde o arquivo com o mesmo cuidado de um documento pessoal.
- Background Sync depende do navegador (Chrome/Android); nos demais, a sincronização acontece ao abrir o app com internet ou pelo botão "Sincronizar agora".

## Roadmap

- Mais matérias e anos escolares
- Vídeos comprimidos (H.264, ≤480p) baixados sob demanda
- Resumo de progresso via WhatsApp ao sincronizar
- Modo professor completo (criar/editar quizzes) com Supabase ou Firebase
- Versão para tablets escolares

## Licença

MIT — veja [LICENSE](LICENSE).
