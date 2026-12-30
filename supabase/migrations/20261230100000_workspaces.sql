-- The two workspaces are part of the product, not of the import: the app names their codes in its contract, and
-- an empty database must still have them. The import keeps its own upsert, which now never has anything to do.
insert into grants.project (code, name) values
  ('kih',    'Keep It Healthy'),
  ('senior', 'Senior')
on conflict (code) do nothing;
