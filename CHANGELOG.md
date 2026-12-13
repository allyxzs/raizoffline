# Changelog

## 1.0.0 — 2026-12-12

Super update da 0.1.0: correções medidas executando o app e o servidor, módulo novo, missão do dia, backup e testes.

### Novidades
- **Módulo Português 6º ano**: 8 quizzes e 3 leituras com flashcards (classes de palavras, pontuação, sinônimos, ortografia, interpretação).
- **Missão do dia** offline: missão determinística pela data (a mesma para toda a turma), com progresso calculado só das tentativas do dia; aparece na tela inicial, no progresso e no resultado do quiz.
- **Backup do progresso**: exportar/importar JSON com tentativas, fila de sincronização e módulos baixados; importar de novo não duplica.
- **Painel do professor** com resumo da turma (alunos, quizzes sincronizados, média de acertos) e mensagens de erro claras.
- Vitrine pública no GitHub Pages (app completo para estudar; sync/ranking só com servidor próprio, com aviso honesto no app).
- `js/regras.js`: regras puras (missão, sequência de dias, tempo, validação de módulo) separadas da interface e testáveis.
- 19 testes automatizados (`npm test`, runner nativo do Node) e CI.

### Correções (todas reproduzidas antes de corrigir)
- **Botão "Refazer" morto**: apontava para o mesmo hash da tela de resultado, então clicar não fazia nada. Agora reinicia o quiz.
- **URL malformada derrubava o servidor**: `/%E0%A4%A` lançava `URIError` sem tratamento e o processo morria. Agora responde 400 e continua vivo.
- **Path traversal para pasta irmã**: `/..%2fpublic2/segredo.txt` era servido porque a checagem era só de prefixo (`public2` começa com `public`). Agora o caminho resolvido precisa estar dentro de `public/`.
- **Evento duplicado no mesmo lote contava duas vezes** (40 pontos em vez de 20): o conjunto de `uid`s vistos agora é atualizado durante o lote.
- **Um evento inválido envenenava o ranking para sempre**: campos faltando viravam `NaN` (serializado como `null`) e `acertos: 9999` em 2 questões era aceito. Agora aluno/eventos são validados; inválidos são ignorados e contados, e o ranking ignora registros legados quebrados.
- **Pedido sem aluno ou com `eventos` não-lista retornava 200**: o cliente apagaria a fila achando que sincronizou. Agora retorna 400 e a fila é mantida.
- **Código da turma sensível a maiúsculas**: sincronizar como `6a` e o professor consultar `6A` mostrava turma vazia. O servidor normaliza para maiúsculas.
- **Caminhos absolutos quebravam sob subpath**: `/api/sync`, `/api/ranking` e `href="/"` apontavam para fora do app em `/raizoffline/`. Tudo relativo agora, incluindo a checagem de API do service worker.
- **Sync fingia sucesso sem servidor**: com a fila vazia e o ranking falhando (ex.: vitrine estática), o app marcava "sincronizado". Agora avisa que não há servidor e preserva a fila.
- **Cadastro só com espaços** criava aluno sem nome nem turma. Agora é recusado.
- **Toque duplo em "Próxima"** podia cair na alternativa da questão seguinte e respondê-la sem querer: respostas nos primeiros 300 ms de cada questão são ignoradas.
- Módulo baixado agora é **validado** (formato e `id` batendo com o catálogo) antes de guardar; catálogo com erro HTTP não apaga o catálogo salvo.
- Tempo de estudo acima de 1 h mostrava "60 min"; agora mostra "1 h", "1 h 1 min" etc.
- Corpo de sincronização acima de 1 MB agora responde 413 (antes destruía a conexão sem resposta); `dados.json` é gravado atomicamente; respostas ganham `X-Content-Type-Options: nosniff`; `HEAD` suportado; rota de API desconhecida responde 404 em JSON.

### Mudanças técnicas
- `package.json` com `"type": "module"` (servidor e testes em ESM, igual ao cliente), `engines.node >= 18`, script `test`.
- Service worker `raiz-v2` com `professor.html` e `js/regras.js` no casco offline.
- Manifest com `id`, `categories` e descrição completa; catálogo com `tamanhoKB` conferido por teste.

## 0.1.0 — 2026-11-24

MVP: PWA offline com Matemática Básica 6º ano (10 quizzes, 3 leituras), progresso local, gamificação simples, sincronização com fila e painel básico do professor.
