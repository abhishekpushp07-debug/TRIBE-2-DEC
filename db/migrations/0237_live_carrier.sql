-- VD-913.04 · A fault on one operator's network. Each record keeps the operator ("jio", "airtel", "vi", "bsnl", "other"), which the
-- edge works out from the address as it does the state. The API sends it behind the kind of network ("4g:vi"): app.beacons() keeps
-- its arguments, and an API that is not replaced yet goes on writing.
alter table app.watch_events add column carrier text;

-- Only these two places of the function change, whatever else a newer version of it holds. A text without them stops the migration.
do $$
declare v_text text := pg_get_functiondef('app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[],
    smallint[], text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[])'::regprocedure);
begin
  v_text := regexp_replace(v_text, 'region, app, net, phone, supplier\)(\s+select to_timestamp)', 'region, app, net, phone, supplier, carrier)\1');
  v_text := regexp_replace(v_text, 'region, app, net, phone, supplier(\s+from m where)',
    'region, app, nullif(split_part(net, '':'', 1), ''''), phone, supplier, nullif(split_part(net, '':'', 2), '''')\1');
  if v_text !~ 'supplier, carrier\)\s+select' or v_text !~ 'split_part\(net.*\s+from m where' then raise exception 'app.beacons() reads otherwise: add the carrier by hand'; end if;
  execute v_text;
end $$;
