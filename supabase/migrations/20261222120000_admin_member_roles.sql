-- Rollback: drop function public.set_member_role(uuid, public.user_status);
-- Existing assignments are retained. No data is changed by this migration.
begin;

create or replace function public.set_member_role(p_user_id uuid, p_role public.user_status)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  current_status public.user_status;
  member_email text;
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'UNAUTHORIZED';
  end if;
  if not private.oa_is_admin() then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  if actor_id = p_user_id then
    raise exception using errcode = '42501', message = 'SELF_ROLE_CHANGE';
  end if;

  -- A distinct, still-authorized operator must remain even for concurrent demotions.
  perform 1 from public.users
  where id in (actor_id, p_user_id)
  order by id for update;
  if not exists (select 1 from public.users where id = actor_id and status = 'ADMIN') then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;

  select status, email into current_status, member_email
  from public.users where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'MEMBER_NOT_FOUND';
  end if;
  if p_role is null or not (
    (current_status = 'MEMBER' and p_role = 'ADMIN') or
    (current_status = 'ADMIN' and p_role = 'MEMBER')
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION';
  end if;

  if p_role = 'ADMIN' then
    perform 1 from public.memberships where user_id = p_user_id for key share;
    if not found then
      raise exception using errcode = '23514', message = 'MEMBERSHIP_REQUIRED';
    end if;
    perform 1 from auth.users
    where id = p_user_id and lower(email) = lower(member_email)
      and email_confirmed_at is not null and deleted_at is null
      and (banned_until is null or banned_until <= now())
    for share;
    if not found then
      raise exception using errcode = '23514', message = 'VERIFIED_MEMBER_REQUIRED';
    end if;
  end if;

  update public.users set status = p_role, updated_at = clock_timestamp()
  where id = p_user_id;
end;
$$;

revoke all on function public.set_member_role(uuid, public.user_status) from public, anon, authenticated;
grant execute on function public.set_member_role(uuid, public.user_status) to authenticated;

commit;
