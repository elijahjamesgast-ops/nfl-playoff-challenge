-- Run once in existing Supabase SQL Editor. Preserve legacy rows; enforce nine picks for new rows.
begin;
alter table public.submissions drop constraint if exists submissions_picks_check;
alter table public.submissions add constraint submissions_picks_check check (jsonb_typeof(picks) = 'array' and jsonb_array_length(picks) = 9) not valid;
create or replace function public.admin_command(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
  raise exception 'Administrator access required' using errcode='42501';
 end if;
 if p_action='status' then
  return jsonb_build_object('submissions_open',(select submissions_open from public.competition_settings where id=true));
 elsif p_action='set_open' then
  if jsonb_typeof(p_payload->'open') is distinct from 'boolean' then raise exception 'Expected boolean open'; end if;
  update public.competition_settings set submissions_open=(p_payload->>'open')::boolean where id=true;
  return jsonb_build_object('ok',true);
 elsif p_action in ('edit_team','delete_team','score_override') then
  if p_action in ('edit_team','delete_team') and coalesce(length(p_payload->>'id'),0)=0 then raise exception 'Missing team ID'; end if;
  if p_action='edit_team' and (length(trim(coalesce(p_payload->>'name',''))) not between 1 and 60 or length(trim(coalesce(p_payload->>'owner',''))) not between 1 and 60 or jsonb_typeof(p_payload->'picks') is distinct from 'array' or jsonb_array_length(p_payload->'picks')<>9) then raise exception 'Invalid team edit'; end if;
  if p_action='score_override' and (coalesce(length(p_payload->>'playerId'),0)=0 or jsonb_typeof(p_payload->'adjustment') is distinct from 'number' or abs((p_payload->>'adjustment')::numeric)>100000) then raise exception 'Invalid score correction'; end if;
  insert into public.admin_actions(action,payload) values(p_action,p_payload) returning id into v_id;
  return jsonb_build_object('ok',true,'queued_id',v_id);
 else raise exception 'Unknown action'; end if;
end $$;
revoke all on function public.admin_command(text,jsonb) from public,anon;
grant execute on function public.admin_command(text,jsonb) to authenticated;
commit;
