drop policy outbox_edge on app.outbox_events;
drop policy media_reseal on app.media_assets;
drop table app.pass_blocks;
drop function app.pass_block_changed(), app.pass_id(uuid);
drop trigger asset_left on app.media_assets;
drop trigger drama_left on app.dramas;
drop trigger episode_left on app.episodes;
drop function app.asset_left(), app.drama_left(), app.episode_left(), app.reseal(uuid, uuid);
