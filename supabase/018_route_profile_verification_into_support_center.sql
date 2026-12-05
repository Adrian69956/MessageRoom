
alter table public.profile_verification_requests
  add column if not exists support_ticket_id uuid references public.support_tickets(id) on delete set null;

create or replace function public.submit_profile_verification_request(p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ticket uuid; v_username text; v_subject text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not coalesce(public.can_use(),false) then raise exception 'account_not_allowed'; end if;
  if length(trim(coalesce(p_reason,''))) not between 10 and 1500 then raise exception 'invalid_reason'; end if;
  if exists(select 1 from public.profiles where id=auth.uid() and verified_until>now()) then raise exception 'already_verified'; end if;
  if exists(select 1 from public.profile_verification_requests where applicant_id=auth.uid() and status='pending') then raise exception 'verification_pending'; end if;
  select username into v_username from public.profiles where id=auth.uid();
  v_subject:='Заявка на галочку · @'||coalesce(v_username,'пользователь');
  insert into public.support_tickets(user_id,category,subject,description)
  values(auth.uid(),'other',v_subject,trim(p_reason)) returning id into v_ticket;
  insert into public.support_messages(ticket_id,sender_id,body)
  values(v_ticket,auth.uid(),'Заявка на получение галочки. '||trim(p_reason));
  insert into public.profile_verification_requests(applicant_id,reason,support_ticket_id)
  values(auth.uid(),trim(p_reason),v_ticket) returning id into v_id;
  insert into public.staff_action_log(actor_id,action,target_type,target_id,details)
  values(auth.uid(),'support_ticket_created','support_ticket',v_ticket,
    jsonb_build_object('category','other','kind','profile_verification','request_id',v_id));
  return v_id;
end; $$;

create or replace function public.owner_review_profile_verification_request(
  p_request_id uuid,p_status text,p_reply text default ''
)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_req public.profile_verification_requests%rowtype; v_until timestamptz; v_message text;
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  if p_status not in ('approved','rejected') then raise exception 'invalid_status'; end if;
  select * into v_req from public.profile_verification_requests where id=p_request_id for update;
  if not found then raise exception 'request_not_found'; end if;
  if v_req.status<>'pending' then raise exception 'request_already_reviewed'; end if;
  if p_status='approved' then
    v_until:=now()+interval '90 days';
    update public.profiles set verified_until=v_until where id=v_req.applicant_id;
    v_message:='Поздравляем! Ваша заявка на галочку одобрена. Галочка действует 90 дней — до '||
      to_char(v_until at time zone 'UTC','DD.MM.YYYY HH24:MI')||' UTC. Проверить остаток можно в настройках аккаунта.';
  else
    v_message:='Ваша заявка на получение галочки отклонена.'||
      case when nullif(trim(coalesce(p_reply,'')),'') is not null then E'\nКомментарий: '||left(trim(p_reply),1500) else '' end;
  end if;
  update public.profile_verification_requests
    set status=p_status,admin_reply=left(coalesce(p_reply,''),1500),
        reviewed_at=now(),reviewed_by=auth.uid(),verified_until=v_until
    where id=p_request_id;
  if v_req.support_ticket_id is not null then
    insert into public.support_messages(ticket_id,sender_id,body)
    values(v_req.support_ticket_id,auth.uid(),v_message);
    update public.support_tickets set updated_at=now() where id=v_req.support_ticket_id;
  end if;
  return v_until;
end; $$;
