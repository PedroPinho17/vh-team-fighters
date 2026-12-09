# plugin/: cópia offline das dependências

Esta pasta guarda uma cópia local de tudo o que o projeto descarrega da internet. Assim é possível instalar e arrancar o projeto sem ligação (numa viagem, com a internet em baixo ou num computador novo sem rede).

Só este `README.md` e o `.gitkeep` vão para o git. O resto (vários GB) fica apenas no teu computador.

## O que está cá dentro

| Pasta / ficheiro | Conteúdo |
| --- | --- |
| `pnpm-store/` | Store do pnpm com todos os pacotes do `pnpm-lock.yaml` (para este sistema operativo) |
| `docker-images/*.tar` | Uma imagem Docker por ficheiro (`docker save`): Postgres, Redis, Garage, Mailpit e a imagem base `node` dos Dockerfiles |
| `docker-images/images.txt` | Lista exata das imagens, `nome:tag@sha256:…` |
| `docker-images/manifest.json` | Usado pelo `plugin:sync` para não voltar a guardar imagens que não mudaram |

## Quando usar

| Situação | Comando |
| --- | --- |
| Com internet, depois de mudar dependências ou imagens (ou antes de ficar sem rede) | `pnpm plugin:sync` |
| Confirmar que a cópia está completa | `pnpm plugin:check` |
| Sem internet, instalar o projeto a partir desta pasta | `pnpm plugin:install-offline` |

### `pnpm plugin:sync` (precisa de internet)

1. Corre `pnpm fetch` numa pasta temporária, com uma cópia do `pnpm-lock.yaml`, e guarda os pacotes em `plugin/pnpm-store`. Não mexe no `node_modules` do projeto nem no `pnpm dev` que estiver a correr, e não altera o `.npmrc` (as instalações normais continuam a usar a store global).
2. Para cada imagem dos `docker-compose*.yml` e dos Dockerfiles: faz `docker pull` se ainda não existir localmente e `docker save` para `plugin/docker-images/`. Imagens que não mudaram não voltam a ser guardadas. Para forçar a versão mais recente: `pnpm plugin:sync --pull`.
3. No fim mostra o tamanho total da pasta.

Opções: `--skip-store` (só imagens), `--skip-images` (só pacotes), `--pull`.

### `pnpm plugin:check`

Faz uma instalação de teste `pnpm install --offline` a partir de `plugin/pnpm-store`, numa pasta temporária (o `node_modules` do projeto não é tocado). Se o pnpm conseguir instalar tudo o que este computador precisa sem internet, a store está completa. Também lista os pacotes do `pnpm-lock.yaml` que não estão na store: normalmente são pacotes opcionais de outros sistemas (por exemplo WebAssembly), que o pnpm não usa aqui.

Depois confirma que cada imagem tem o seu `.tar`, está em `images.txt` e está carregada no Docker. Sai com erro (código 1) e mostra o que falta.

Opções: `--no-docker` (verifica só os ficheiros, útil com o Docker desligado), `--quick` (só compara o `pnpm-lock.yaml` com a store, sem instalação de teste; mais rápido mas mais exigente).

### `pnpm plugin:install-offline` (sem internet)

1. Pára o `pnpm dev`.
2. Corre `pnpm plugin:install-offline`, que executa:
   - `pnpm install --offline --frozen-lockfile --store-dir ./plugin/pnpm-store`
   - `docker load` de cada `.tar` em `plugin/docker-images/`
3. Se o `node_modules` atual veio da store global, o pnpm tem de o apagar e reinstalar. O script pára e explica; para continuar: `pnpm plugin:install-offline --purge`.
4. Depois, como sempre: `pnpm docker:up`, `pnpm db:migrate` e `pnpm dev`.

Opções: `--purge`, `--skip-pnpm`, `--skip-images`.

## Limites

- A store só tem os pacotes do sistema operativo onde o `plugin:sync` correu (por exemplo Windows x64). Para outro sistema, corre o `plugin:sync` nesse computador.
- As imagens da API e do site (`docker compose build`) instalam pacotes dentro do contentor e precisam de internet. Sem rede, usa o modo de desenvolvimento (`pnpm dev`) com os serviços do Docker (`pnpm docker:up`).
- A cópia corresponde ao `pnpm-lock.yaml` do momento do `plugin:sync`. Depois de um `pnpm add` ou de mudar de branch, volta a correr `pnpm plugin:sync` com internet.
