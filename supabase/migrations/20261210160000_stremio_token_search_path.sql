-- Add-on do Stremio (10/12/2026; claude/stremio.md): o gerador de chaves com o
-- search_path fixo, como pede o conselheiro de segurança do Supabase. Ele só usa
-- extensions.gen_random_bytes (com o esquema escrito) e funções do pg_catalog.

alter function private.stremio_new_token() set search_path = '';
