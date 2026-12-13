#!/bin/sh
set -e

# Em compose, remontar URLs internos a partir de POSTGRES_HOST / REDIS_HOST
# (ignora @127.0.0.1 do .env do host).
if [ -n "${POSTGRES_HOST:-}" ]; then
  # A API liga-se com o papel próprio (APP_DB_USER / APP_DB_PASSWORD, sem superutilizador;
  # ver docker/db-app-role.sh). Sem eles, usa o POSTGRES_USER da imagem, como antes.
  if [ -n "${APP_DB_USER:-}" ] && [ -n "${APP_DB_PASSWORD:-}" ]; then
    DB_USER_VAR=APP_DB_USER
    DB_PASSWORD_VAR=APP_DB_PASSWORD
  elif [ -n "${APP_DB_USER:-}" ] || [ -n "${APP_DB_PASSWORD:-}" ]; then
    echo "ERRO: defina APP_DB_USER e APP_DB_PASSWORD juntos (ou nenhum dos dois)." >&2
    exit 1
  else
    echo "AVISO: APP_DB_USER/APP_DB_PASSWORD não definidos: a API liga-se ao Postgres com POSTGRES_USER, que na imagem oficial é superutilizador. Ver docs/engenharia/11-operacao.md («Papel da API na base de dados»)." >&2
    DB_USER_VAR=POSTGRES_USER
    DB_PASSWORD_VAR=POSTGRES_PASSWORD
  fi
  ENCODED_USER=$(DB_USER_VAR="$DB_USER_VAR" node -p "encodeURIComponent(process.env[process.env.DB_USER_VAR] || 'vh')")
  ENCODED_PW=$(DB_PASSWORD_VAR="$DB_PASSWORD_VAR" node -p "encodeURIComponent(process.env[process.env.DB_PASSWORD_VAR] || '')")
  DB_NAME="${POSTGRES_DB:-vh_team}"
  export DATABASE_URL="postgresql://${ENCODED_USER}:${ENCODED_PW}@${POSTGRES_HOST}:5432/${DB_NAME}"
fi

if [ -n "${REDIS_HOST:-}" ]; then
  if [ -n "${REDIS_PASSWORD:-}" ]; then
    ENCODED_REDIS_PW=$(node -p "encodeURIComponent(process.env.REDIS_PASSWORD)")
    export REDIS_URL="redis://:${ENCODED_REDIS_PW}@${REDIS_HOST}:6379"
  else
    export REDIS_URL="redis://${REDIS_HOST}:6379"
  fi
fi

cd /app/packages/database
node dist/migrate.js
cd /app/apps/api
exec node dist/main.js
