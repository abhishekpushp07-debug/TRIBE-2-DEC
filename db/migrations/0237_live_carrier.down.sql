do $$
declare v_text text := pg_get_functiondef('app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[],
    smallint[], text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[])'::regprocedure);
begin
  v_text := replace(v_text, 'supplier, carrier)', 'supplier)');
  v_text := replace(v_text, 'nullif(split_part(net, '':'', 1), ''''), phone, supplier, nullif(split_part(net, '':'', 2), '''')', 'net, phone, supplier');
  execute v_text;
end $$;
alter table app.watch_events drop column carrier;
