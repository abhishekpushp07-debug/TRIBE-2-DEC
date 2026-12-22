drop trigger page_channel on app.channels;
create trigger page_channel after update on app.channels for each row
  when (((old.state = 'active' and not old.held) or (new.state = 'active' and not new.held))
    and (old.name, old.bio, old.state, old.held) is distinct from (new.name, new.bio, new.state, new.held))
  execute function app.page_channel();
drop trigger hold_handle on app.handles;
drop trigger hold_name_change on app.channels;
drop trigger hold_name on app.channels;
drop function app.appeal_name(text), app.my_wish(), app.decide_name(uuid, boolean, text), app.name_desk(), app.mark_desk(), app.mark_channel(uuid, boolean, text),
  app.protect_name(text, text), app.shield_name(text, uuid), app.hold_handle(), app.hold_name(), app.wish_name(uuid, text, text), app.name_twin(uuid, text);
alter table app.data_map no force row level security;
delete from app.data_map where relation in ('name_checks', 'protected_names', 'mark_asks');
alter table app.data_map force row level security;
drop table app.mark_asks, app.name_checks, app.protected_names;
alter table app.channels drop constraint channels_signs, drop column verified, drop column look, drop column sound;
drop function app.name_near(text, text), app.name_look(text), app.name_sound(text);
