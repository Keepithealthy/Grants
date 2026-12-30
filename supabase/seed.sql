-- Synthetic local data only. Never real people, never real grant paperwork.
--
-- Two accounts so the app can be opened and the end-to-end tests can sign in after every `db reset`.
-- The real allowlist lives on the real project and is never written here.

insert into grants.member (id, email, name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'wlascicielka@local.test', 'Właścicielka (lokalnie)', 'owner'),
  ('00000000-0000-0000-0000-0000000000a2', 'czlonkini@local.test',    'Członkini (lokalnie)',    'member')
on conflict (email) do nothing;

-- Matching sign-ins. The password is 'grants-local-dev' and only ever works against a local container.
do $$
declare
  v_account record;
begin
  for v_account in
    select * from (values
      ('00000000-0000-0000-0000-0000000000b1'::uuid, 'wlascicielka@local.test'),
      ('00000000-0000-0000-0000-0000000000b2'::uuid, 'czlonkini@local.test'),
      -- signs in, but is deliberately absent from grants.member: proves the allowlist is what grants access
      ('00000000-0000-0000-0000-0000000000b3'::uuid, 'obcy@local.test')
    ) as t(id, email)
  loop
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      -- GoTrue reads these into plain strings, so they have to be empty text rather than null
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values (
      v_account.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      v_account.email, extensions.crypt('grants-local-dev', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
      '', '', '', '', '', '', '', '')
    on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
    values (
      gen_random_uuid(), v_account.id, v_account.id::text, 'email',
      jsonb_build_object('sub', v_account.id::text, 'email', v_account.email, 'email_verified', true),
      now(), now())
    on conflict do nothing;
  end loop;
end $$;
