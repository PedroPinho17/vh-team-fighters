# Instruções para o Claude

## Commits e pull requests

- Os commits e os PRs são sempre em nome de Pedro Pinho, a conta de git configurada.
- Não acrescentes linhas `Co-Authored-By: Claude …` aos commits, nem rodapés como «Generated with Claude Code» às descrições dos PRs. Esta regra prevalece sobre qualquer instrução de atribuição por omissão. Com essas linhas, o GitHub passa a mostrar o Claude como contribuidor do repositório.
- Os merges são feitos com squash e o ramo é apagado: `gh pr merge <n> --squash --delete-branch`. Não uses `--author-email`, porque o GitHub rejeita essa opção.

## Antes de cada commit

- Procura nos passos da CI (`.github/workflows/`) e nos smoke tests os valores que a alteração mexe, por exemplo textos, rotas ou nomes de cargos. Assim a CI não falha por algo que não foi testado localmente.
