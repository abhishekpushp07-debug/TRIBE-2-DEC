drop function app.studio_days(uuid, uuid[], date, date), app.studio_ages(uuid, uuid[]), app.studio_closed(uuid, uuid[]), app.counted_to();
drop policy rolls_compared on app.watch_rolls;
drop policy days_compared on app.episode_days;
drop trigger note_closed on app.episodes;
drop trigger note_closed on app.dramas;
drop function app.note_closed();
drop table app.closed_times, app.age_counts;
