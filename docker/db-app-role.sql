-- Papel de login da API, sem superutilizador (idempotente: pode correr mais de uma vez).
--
-- Corre com o superutilizador do Postgres (POSTGRES_USER), na base da aplicação:
--   psql -v ON_ERROR_STOP=1 -d vh_team -v app_user=vh_app -v app_password='...' -f db-app-role.sql
-- Normalmente através de docker/db-app-role.sh, que lê APP_DB_USER / APP_DB_PASSWORD.
--
-- O que faz:
--   1. cria (ou atualiza) o papel LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE e a palavra-passe;
--   2. cria os papéis NOLOGIN do assistente que faltem, para a API nunca precisar de CREATEROLE;
--   3. dá-lhe esses papéis (com ADMIN OPTION, que as migrações usam para os voltar a dar);
--   4. CONNECT, CREATE e TEMPORARY na base (CREATE para as migrações criarem esquemas);
--   5. passa para ele a posse dos esquemas public, assistant_admin e assistant_public e de tudo
--      o que lá está (tabelas, vistas, sequências, tipos, funções), exceto objetos de extensões.
-- Não apaga nada e não altera dados.

\set ON_ERROR_STOP on

SELECT (:'app_user' !~ '^[a-z_][a-z0-9_]{0,62}$') AS bad_name \gset
\if :bad_name
  DO $$ BEGIN RAISE EXCEPTION 'ERRO: nome de papel inválido (só minúsculas, algarismos e _).'; END $$;
\endif

SELECT (:'app_user' = current_user) AS same_user \gset
\if :same_user
  DO $$ BEGIN RAISE EXCEPTION 'ERRO: o papel da API tem de ser diferente do superutilizador que corre este script.'; END $$;
\endif

SELECT (length(:'app_password') < 16) AS short_password \gset
\if :short_password
  DO $$ BEGIN RAISE EXCEPTION 'ERRO: a palavra-passe do papel da API tem de ter pelo menos 16 caracteres.'; END $$;
\endif

BEGIN;

SELECT format('CREATE ROLE %I LOGIN', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec

ALTER ROLE :"app_user" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';

-- Papéis do assistente (partilhados no cluster; as migrações também os criam se faltarem).
SELECT format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r)
FROM unnest(ARRAY['vh_assistant_admin', 'vh_assistant_editor', 'vh_assistant_public', 'vh_assistant_admin_pii']) AS r
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec

SELECT format('GRANT %I TO %I WITH ADMIN OPTION', r, :'app_user')
FROM unnest(ARRAY['vh_assistant_admin', 'vh_assistant_editor', 'vh_assistant_public', 'vh_assistant_admin_pii']) AS r \gexec

SELECT format('GRANT CONNECT, CREATE, TEMPORARY ON DATABASE %I TO %I', current_database(), :'app_user') \gexec

-- Esquemas.
SELECT format('ALTER SCHEMA %I OWNER TO %I', nspname, :'app_user')
FROM pg_namespace
WHERE nspname IN ('public', 'assistant_admin', 'assistant_public') \gexec

-- Tabelas, vistas e sequências soltas (as de colunas serial/identity mudam com a tabela).
SELECT format(
  'ALTER %s %I.%I OWNER TO %I',
  CASE c.relkind
    WHEN 'r' THEN 'TABLE'
    WHEN 'p' THEN 'TABLE'
    WHEN 'f' THEN 'FOREIGN TABLE'
    WHEN 'v' THEN 'VIEW'
    WHEN 'm' THEN 'MATERIALIZED VIEW'
    WHEN 'S' THEN 'SEQUENCE'
  END,
  n.nspname, c.relname, :'app_user'
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'assistant_admin', 'assistant_public')
  AND c.relkind IN ('r', 'p', 'f', 'v', 'm', 'S')
  AND pg_get_userbyid(c.relowner) <> :'app_user'
  AND NOT EXISTS (
    SELECT 1 FROM pg_depend d
    WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
  )
  AND NOT (
    c.relkind = 'S' AND EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid
        AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')
    )
  )
ORDER BY c.relkind = 'S', n.nspname, c.relname \gexec

-- Tipos (enums, domínios, compostos soltos, intervalos).
SELECT format(
  'ALTER %s %I.%I OWNER TO %I',
  CASE t.typtype WHEN 'd' THEN 'DOMAIN' ELSE 'TYPE' END,
  n.nspname, t.typname, :'app_user'
)
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname IN ('public', 'assistant_admin', 'assistant_public')
  AND (t.typtype IN ('e', 'd', 'r') OR (t.typtype = 'c' AND (SELECT relkind FROM pg_class WHERE oid = t.typrelid) = 'c'))
  AND pg_get_userbyid(t.typowner) <> :'app_user'
  AND NOT EXISTS (
    SELECT 1 FROM pg_depend d
    WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e'
  ) \gexec

-- Funções e procedimentos.
SELECT format('ALTER ROUTINE %s OWNER TO %I', p.oid::regprocedure, :'app_user')
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'assistant_admin', 'assistant_public')
  AND pg_get_userbyid(p.proowner) <> :'app_user'
  AND NOT EXISTS (
    SELECT 1 FROM pg_depend d
    WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
  ) \gexec

COMMIT;

SELECT rolname AS papel, rolsuper AS superutilizador, rolcreaterole AS cria_papeis, rolcreatedb AS cria_bases
FROM pg_roles WHERE rolname = :'app_user';
