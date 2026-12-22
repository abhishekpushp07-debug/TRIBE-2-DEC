-- Lost are the cut-offs made by staff (app.pass_blocks) and every line of the edge's block list (app.edge_blocks): what was taken
-- back opens again until its passes end, so keep a copy of both tables first.
drop trigger grant_ended on app.grants;
drop trigger session_passes_end on app.sessions;
drop trigger channel_left on app.channels;
drop trigger free_changed on app.dramas;
drop trigger asset_left on app.media_assets;
drop trigger drama_left on app.dramas;
drop trigger episode_left on app.episodes;
drop policy outbox_edge on app.outbox_events;
drop policy media_reseal on app.media_assets;
drop policy episodes_trigger on app.episodes;
drop policy dramas_trigger on app.dramas;
drop policy grants_trigger on app.grants;
drop table app.pass_blocks, app.passes, app.edge_blocks, app.episodes_gone;
drop function app.grant_ended(), app.session_passes_end(), app.pass_blocked(), app.pass_lines(uuid), app.pass_lock(uuid), app.channel_left(), app.free_changed(), app.edge_blocks_changed(), app.edge_purge(uuid, jsonb), app.asset_left(), app.drama_left(), app.drama_off(uuid),
  app.episode_left(), app.reseal(uuid, uuid);
