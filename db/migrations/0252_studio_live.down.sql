drop function app.live_page(uuid, uuid, uuid);
drop policy rolls_page on app.watch_rolls;
drop policy days_page on app.episode_days;
drop table app.live_hours, app.live_minutes, app.next_plays;
drop aggregate app.together(app.live_sum);
drop function app.live_shown(bigint, app.live_sum, boolean), app.live_told(app.live_sum), app.live_add(app.live_sum, app.live_sum), app.live_cell(bigint, bigint, integer[]), app.ten_people(integer[], integer[]);
drop type app.live_sum;
drop trigger guard_next on app.dramas;
drop function app.guard_next();
