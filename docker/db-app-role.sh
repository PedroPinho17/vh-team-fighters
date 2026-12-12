#!/bin/sh
# Cria ou atualiza o papel de login da API sem superutilizador (ver docker/db-app-role.sql).
# Idempotente. Corre no contentor do Postgres, com o superutilizador da imagem:
#   APP_DB_USER=vh_app APP_DB_PASSWORD='...' sh /caminho/db-app-role.sh
# Também serve de script de arranque de uma base nova (/docker-entrypoint-initdb.d).
# Nunca escreve a palavra-passe no ecrã.
set -eu

if [ -z "${APP_DB_PASSWORD:-}" ]; then
  # Base nova sem as variáveis: não bloqueia o arranque do Postgres (a API usa POSTGRES_USER, com aviso).
  case "$0" in
    /docker-entrypoint-initdb.d/*)
      echo "AVISO: APP_DB_PASSWORD não definido; o papel da API (vh_app) não foi criado. Ver docs/engenharia/11-operacao.md §7." >&2
      exit 0
      ;;
  esac
  echo "ERRO: defina APP_DB_PASSWORD (pelo menos 16 caracteres)." >&2
  exit 2
fi

app_role_sql="${APP_ROLE_SQL:-$(dirname "$0")/db-app-role.sql}"

psql -v ON_ERROR_STOP=1 \
  -U "${POSTGRES_USER:-postgres}" \
  -d "${POSTGRES_DB:-vh_team}" \
  -v app_user="${APP_DB_USER:-vh_app}" \
  -v app_password="$APP_DB_PASSWORD" \
  -f "$app_role_sql"
