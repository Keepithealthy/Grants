-- The owner's account in the cloud project, by its number because the repository is public. Any other database has no such
-- account, so nothing is added there.
insert into grants.member (email, name, role, auth_id)
select email, 'Jan', 'owner', id from auth.users where id = '04aa646d-c9c4-47d1-8ff8-d43b5143415c';
