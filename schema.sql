begin;
create table if not exists public.daily180_progress(
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 rev bigint not null check (rev>0),
 payload text not null check (octet_length(payload) <= 1800000),
 updated_at timestamptz not null default now()
);
alter table public.daily180_progress enable row level security;
revoke all on public.daily180_progress from public,anon,authenticated;
grant select on public.daily180_progress to authenticated;
drop policy if exists daily180_read on public.daily180_progress;
create policy daily180_read on public.daily180_progress for select to authenticated using (owner=(select auth.uid()));
create or replace function public.daily180_save(expected bigint, content text)
returns bigint language plpgsql security definer set search_path='' as $$
declare account uuid := auth.uid(); saved bigint;
begin
 if account is null then raise exception 'Authentication required'; end if;
 if expected=0 then
   insert into public.daily180_progress(owner,rev,payload) values(account,1,content)
   on conflict(owner) do nothing returning rev into saved;
 else
   update public.daily180_progress set rev=rev+1,payload=content,updated_at=now()
   where owner=account and rev=expected returning rev into saved;
 end if;
 return coalesce(saved,0);
end; $$;
revoke all on function public.daily180_save(bigint,text) from public,anon;
grant execute on function public.daily180_save(bigint,text) to authenticated;
commit;
