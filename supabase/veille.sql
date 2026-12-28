-- La veille : ce qui empêche Supabase de mettre le projet en pause.
--
-- L'offre gratuite met en pause un projet dont la base reste sans activité
-- pendant 7 jours. Les salons en ligne n'utilisent que la diffusion de
-- messages, sans table : ils ne suffisent pas à la tenir éveillée. Chaque
-- jour, une tâche GitHub (.github/workflows/veille-supabase.yml) appelle donc
-- la fonction ci-dessous, qui écrit la date du jour.
--
-- Une seule ligne, toujours la même : la table ne grossit jamais. La clé
-- publique peut appeler la fonction, rien d'autre : ni lire ni toucher la
-- table, ni choisir ce qui s'y écrit.
--
-- À exécuter une fois, dans l'éditeur SQL du projet Supabase
-- (Dashboard → SQL Editor → New query → coller → Run). Le fichier peut être
-- rejoué sans dommage.

create table if not exists public.veille (
  id  smallint primary key default 1 check (id = 1),
  vu  timestamptz not null default now()
);

comment on table public.veille is
  'Dernier passage de la tâche qui garde le projet éveillé. Une seule ligne.';

alter table public.veille enable row level security;
revoke all on public.veille from anon, authenticated;

create or replace function public.veiller()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  insert into public.veille (id, vu) values (1, now())
  on conflict (id) do update set vu = excluded.vu
  returning vu;
$$;

revoke all on function public.veiller() from public;
grant execute on function public.veiller() to anon, authenticated;

-- L'API découvre la fonction tout de suite, sans attendre.
notify pgrst, 'reload schema';
