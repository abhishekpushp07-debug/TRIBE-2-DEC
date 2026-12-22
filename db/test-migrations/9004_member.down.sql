drop function app.sign_in(text, text, text, bytea, boolean, integer);
alter table app.accounts
  alter column phone_key drop default,
  alter column phone_hash drop default,
  alter column phone_sealed drop default,
  alter column pin_hash drop default,
  alter column age_declared_at drop default,
  alter column terms_version drop default;
