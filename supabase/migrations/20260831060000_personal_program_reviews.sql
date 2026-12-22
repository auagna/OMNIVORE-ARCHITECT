-- Private participant reviews for published Programs that have ended.

begin;

create table public.personal_program_reviews (
  program_id uuid not null,
  user_id uuid not null,
  body text not null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (program_id, user_id),
  foreign key (program_id, user_id)
    references public.participations (program_id, user_id) on delete cascade,
  constraint personal_program_reviews_body_valid check (
    pg_catalog.char_length(body) between 1 and 1000
    and body = pg_catalog.regexp_replace(body, '^[[:space:]]+|[[:space:]]+$', '', 'g')
  )
);

create index personal_program_reviews_owner_recent_idx
  on public.personal_program_reviews (user_id, updated_at desc);

create function private.oa_can_review_own_program(p_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.oa_is_active_user() and exists (
    select 1
    from public.participations as participation
    join public.programs as program on program.id = participation.program_id
    where participation.program_id = p_program_id
      and participation.user_id = auth.uid()
      and participation.status = 'CONFIRMED'
      and public.program_has_published_version(program.id)
      and (
        program.status = 'COMPLETED'
        or (
          program.status in ('OPEN', 'CLOSED')
          and program.end_at is not null
          and program.end_at <= pg_catalog.now()
        )
      )
  );
$$;

revoke all on function private.oa_can_review_own_program(uuid)
  from public, anon, authenticated;
grant execute on function private.oa_can_review_own_program(uuid)
  to authenticated;

alter table public.personal_program_reviews enable row level security;
revoke all on table public.personal_program_reviews from public, anon, authenticated;
grant select on table public.personal_program_reviews to authenticated;

create policy "Participants read their own eligible reviews" on public.personal_program_reviews
for select to authenticated
using (
  user_id = (select auth.uid()) and private.oa_can_review_own_program(program_id)
);

create function public.save_own_program_review(p_program_id uuid, p_body text)
returns public.personal_program_reviews
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_body text := nullif(pg_catalog.regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_result public.personal_program_reviews%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'UNAUTHORIZED';
  end if;

  if p_program_id is null or v_body is null or pg_catalog.char_length(v_body) > 1000 then
    raise exception using errcode = '22023', message = 'INVALID_PROGRAM_REVIEW_INPUT';
  end if;

  -- Keep lifecycle lock order and prevent permission-bearing rows from
  -- changing between eligibility check and the write below.
  perform 1 from public.users as member where member.id = v_user_id for share;
  perform 1 from public.programs as program where program.id = p_program_id for share;
  perform 1 from public.participations as participation
    where participation.program_id = p_program_id and participation.user_id = v_user_id
    for share;

  if not private.oa_can_review_own_program(p_program_id) then
    raise exception using errcode = '42501', message = 'PROGRAM_REVIEW_NOT_ALLOWED';
  end if;

  insert into public.personal_program_reviews (program_id, user_id, body)
  values (p_program_id, v_user_id, v_body)
  on conflict (program_id, user_id) do update
    set body = excluded.body,
        updated_at = pg_catalog.now()
  returning * into v_result;

  return v_result;
end;
$$;

revoke all on function public.save_own_program_review(uuid, text)
  from public, anon, authenticated;
grant execute on function public.save_own_program_review(uuid, text)
  to authenticated;

comment on table public.personal_program_reviews is
  'Participant-owned reviews. Only the eligible author can read or save each row.';

commit;
