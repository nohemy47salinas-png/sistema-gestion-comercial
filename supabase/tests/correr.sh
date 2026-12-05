#!/usr/bin/env bash
# Crea una base vacía, aplica todas las migraciones y corre las pruebas.
# Uso: PGHOST=localhost PGUSER=postgres supabase/tests/correr.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${PRUEBAS_DB:-bodega_pruebas}
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/stub_supabase.sql
for f in supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
psql -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/pruebas.sql 2>&1 | sed -n 's/^psql:[^:]*:[0-9]*: NOTICE:  //p; /ERROR/p; /TODAS/p'
