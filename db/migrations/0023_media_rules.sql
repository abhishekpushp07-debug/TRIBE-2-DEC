-- VD phase 2 · Rules the database keeps for media, whatever code talks to it.

-- What the file says about itself (C2PA content credentials, IPTC digital source type), read before conversion strips it.
alter table app.media_assets add column ai_marks jsonb;

-- A mark that names a trained model sets the drama's AI label, and no edit takes it off again.
create function app.mark_ai() returns trigger language plpgsql set search_path = '' as $$
begin
  update app.dramas set ai_made = true, updated_at = now() where id = new.drama_id and ai_made is distinct from true;
  return null;
end $$;
create trigger mark_ai after update of ai_marks on app.media_assets for each row
  when (new.ai_marks @> '{"ai": true}') execute function app.mark_ai();
create function app.keep_ai_label() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_made is distinct from true
     and exists (select from app.media_assets m where m.drama_id = new.id and m.ai_marks @> '{"ai": true}') then
    new.ai_made := true;
  end if;
  return new;
end $$;
create trigger keep_ai_label before update of ai_made on app.dramas for each row execute function app.keep_ai_label();
