-- Expiry Manager / Supabase compatibility check
-- SAFE: this file contains SELECT statements only. It does not create, alter,
-- delete, or overwrite any database objects or records.
-- Your existing project uses expiry_batches and the manager/seller roles.
-- Do NOT run the old starter schema that refers to product_batches/admin.

select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('profiles', 'products', 'expiry_batches')
order by table_name;

select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('profiles', 'products', 'expiry_batches')
order by table_name, ordinal_position;

select id, username, full_name, role
from public.profiles
where id = auth.uid();
