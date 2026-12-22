-- P004 A.G. Rebuild the response from a resource ID under current permissions.
-- No payload, signed link or arbitrary nested JSON belongs in the receipt.
alter table app.idempotency_keys add constraint command_reference check (
  response_ref is null or
  coalesce(response_ref = '{}'::jsonb or (
    response_ref = jsonb_build_object('id', response_ref ->> 'id')
    and (response_ref ->> 'id') collate "C"
      ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), false)
) not valid;
