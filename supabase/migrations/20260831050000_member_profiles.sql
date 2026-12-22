-- OMNIVORE ARCHITECT member profiles and private account avatars.

begin;

alter table public.users
  add column given_name text,
  add column family_name text,
  add column social_id text,
  add constraint users_given_name_valid check (
    given_name is null or (
      pg_catalog.char_length(given_name) between 1 and 80
      and given_name = pg_catalog.regexp_replace(given_name, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    )
  ),
  add constraint users_family_name_valid check (
    family_name is null or (
      pg_catalog.char_length(family_name) between 1 and 80
      and family_name = pg_catalog.regexp_replace(family_name, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    )
  ),
  add constraint users_social_id_valid check (
    social_id is null or (
      pg_catalog.char_length(social_id) between 1 and 80
      and social_id = pg_catalog.regexp_replace(social_id, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    )
  );

create function public.update_own_profile(
  p_given_name text,
  p_family_name text,
  p_bio text,
  p_social_id text
)
returns public.users
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_given_name text := nullif(pg_catalog.regexp_replace(p_given_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_family_name text := nullif(pg_catalog.regexp_replace(p_family_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_bio text := nullif(pg_catalog.regexp_replace(p_bio, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_social_id text := nullif(pg_catalog.regexp_replace(p_social_id, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_result public.users%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'UNAUTHORIZED';
  end if;

  if v_given_name is null or pg_catalog.char_length(v_given_name) > 80
     or pg_catalog.char_length(v_family_name) > 80
     or pg_catalog.char_length(v_bio) > 500
     or pg_catalog.char_length(v_social_id) > 80 then
    raise exception using errcode = '22023', message = 'INVALID_PROFILE_INPUT';
  end if;

  update public.users as member
  set given_name = v_given_name,
      family_name = v_family_name,
      name = pg_catalog.concat_ws(' ', v_family_name, v_given_name),
      bio = v_bio,
      social_id = v_social_id,
      updated_at = pg_catalog.now()
  where member.id = v_user_id
  returning member.* into v_result;

  if not found then
    raise exception using errcode = 'P0002', message = 'PROFILE_NOT_FOUND';
  end if;

  return v_result;
end;
$$;

revoke all on function public.update_own_profile(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.update_own_profile(text, text, text, text)
  to authenticated;

comment on function public.update_own_profile(text, text, text, text) is
  'Updates the signed-in owner profile. Display name is computed from the stored name fields.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-avatars', 'member-avatars', false, 196608, array['image/jpeg']);

create policy "Members read their own avatar" on storage.objects
for select to authenticated
using (
  bucket_id = 'member-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
);

create policy "Members upload their own avatar" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'member-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
);

create policy "Members replace their own avatar" on storage.objects
for update to authenticated
using (
  bucket_id = 'member-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
)
with check (
  bucket_id = 'member-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
);

commit;
