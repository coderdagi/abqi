-- Native Telegram bot platform.
-- Webhook authenticates Telegram user -> linked profile, then calls these
-- service-role-only RPCs. Each RPC impersonates that profile for the
-- transaction (request.jwt.claims) so existing guards apply unchanged:
-- booking price/child/verified-teacher, manual payment approval,
-- self-approval block, teacher verification, attendance.
alter table public.telegram_bot_sessions drop constraint if exists telegram_bot_sessions_flow_check;
alter table public.telegram_bot_sessions add constraint telegram_bot_sessions_flow_check
  check (flow in ('verify','book','pay','ad','attendance','admin_pay','admin_teacher','announce','profile','child'));

create or replace function public.bot_act_as(p_actor uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists (select 1 from public.profiles where id=p_actor and coalesce(is_disabled,false)=false) then
    raise exception 'Account not found or disabled.' using errcode='42501';
  end if;
  perform set_config('request.jwt.claims',
    json_build_object('sub',p_actor,'role','authenticated')::text,true);
end $$;

create or replace function public.bot_create_booking(
  p_actor uuid,p_teacher uuid,p_ad uuid,p_child uuid,p_subject text,
  p_date date,p_time text,p_format text,p_area text,p_quantity numeric,p_note text)
returns public.bookings language plpgsql security definer set search_path=public as $$
declare v_t public.teachers; v_ad public.teacher_ads; v_role text; v_name text;
  v_unit int; v_type text; v_row public.bookings;
begin
  perform public.bot_act_as(p_actor);
  select role,name into v_role,v_name from public.profiles where id=p_actor;
  if v_role not in ('learner','parent') then raise exception 'Only a student or parent can book.'; end if;
  if p_date < (now() at time zone 'Africa/Addis_Ababa')::date then raise exception 'Choose a future date.'; end if;
  if p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](–|-)([01][0-9]|2[0-3]):[0-5][0-9]$' and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Time must be HH:MM or HH:MM-HH:MM.';
  end if;
  if p_format not in ('Online','In person') then raise exception 'Format must be Online or In person.'; end if;
  select * into v_t from public.teachers where user_id=p_teacher and verified;
  if not found then raise exception 'Teacher must be a verified teacher.'; end if;
  v_unit:=v_t.price_etb; v_type:=coalesce(v_t.price_type,'lesson');
  if p_ad is not null then
    select * into v_ad from public.teacher_ads where id=p_ad and status='active' and user_id=p_teacher;
    if not found then raise exception 'Course ad not found for this teacher.'; end if;
    v_unit:=v_ad.price_etb; v_type:=coalesce(v_ad.price_type,'lesson');
  end if;
  insert into public.bookings(parent_id,child_id,child_name,teacher_id,teacher_name,subject,
    booking_date,booking_time,format,area,price_etb,unit_price_etb,price_type,price_quantity,ad_id,note)
  values(p_actor,case when v_role='parent' then p_child else null end,
    coalesce(v_name,'Student'),p_teacher,v_t.name,trim(p_subject),p_date,p_time,p_format,
    nullif(trim(coalesce(p_area,'')),''),round(v_unit*p_quantity),v_unit,v_type,p_quantity,p_ad,
    nullif(trim(coalesce(p_note,'')),''))
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.bot_submit_payment(p_actor uuid,p_booking uuid,p_method text,p_reference text)
returns public.bookings language plpgsql security definer set search_path=public as $$
declare v_row public.bookings;
begin
  perform public.bot_act_as(p_actor);
  if p_method not in ('telebirr','cbe') then raise exception 'Choose Telebirr or CBE.'; end if;
  if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Enter the transaction reference.'; end if;
  update public.bookings set status='awaiting_verification',payment_status='pending',
    payment_reference=trim(p_reference),payment_method=p_method
   where id=p_booking and parent_id=p_actor returning * into v_row;
  if not found then raise exception 'Booking not found for your account.'; end if;
  return v_row;
end $$;

create or replace function public.bot_teacher_decide_booking(p_actor uuid,p_booking uuid,p_accept boolean,p_reason text)
returns public.bookings language plpgsql security definer set search_path=public as $$
declare v_row public.bookings;
begin
  perform public.bot_act_as(p_actor);
  update public.bookings set status=case when p_accept then 'accepted' else 'declined' end,
    reject_reason=case when p_accept then null else nullif(trim(coalesce(p_reason,'')),'') end
   where id=p_booking and teacher_id=p_actor returning * into v_row;
  if not found then raise exception 'Request not found for your teacher account.'; end if;
  return v_row;
end $$;

create or replace function public.bot_cancel_booking(p_actor uuid,p_booking uuid)
returns public.bookings language plpgsql security definer set search_path=public as $$
declare v_row public.bookings;
begin
  perform public.bot_act_as(p_actor);
  update public.bookings set status='cancelled'
   where id=p_booking and parent_id=p_actor returning * into v_row;
  if not found then raise exception 'Booking not found for your account.'; end if;
  return v_row;
end $$;

create or replace function public.bot_decide_payment(p_actor uuid,p_booking uuid,p_approve boolean,p_reason text)
returns public.bookings language plpgsql security definer set search_path=public as $$
begin
  perform public.bot_act_as(p_actor);
  return public.decide_payment(p_booking,p_approve,p_reason);
end $$;

create or replace function public.bot_decide_teacher(p_actor uuid,p_teacher uuid,p_approve boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
  perform public.bot_act_as(p_actor);
  return public.decide_teacher_verification(p_teacher,p_approve,p_reason);
end $$;

create or replace function public.bot_create_ad(p_actor uuid,p_title text,p_subject text,p_description text,
  p_price int,p_price_type text,p_format text,p_area text,p_level text,p_duration int,p_images text[])
returns public.teacher_ads language plpgsql security definer set search_path=public as $$
declare v_row public.teacher_ads;
begin
  perform public.bot_act_as(p_actor);
  if not exists(select 1 from public.profiles where id=p_actor and role='teacher') then
    raise exception 'Only teachers can post course ads.';
  end if;
  if p_price_type not in ('hour','lesson','week','month','course') then raise exception 'Invalid price type.'; end if;
  if p_format not in ('online','in-person','both') then raise exception 'Invalid format.'; end if;
  insert into public.teacher_ads(user_id,title,subject,description,price_etb,price_type,format,area,level,duration_minutes,image_urls,status)
  values(p_actor,trim(p_title),trim(p_subject),trim(p_description),p_price,p_price_type,p_format,
    trim(p_area),trim(coalesce(p_level,'')),coalesce(p_duration,60),coalesce(p_images,'{}'),'active')
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.bot_set_ad_status(p_actor uuid,p_ad uuid,p_status text)
returns public.teacher_ads language plpgsql security definer set search_path=public as $$
declare v_row public.teacher_ads;
begin
  perform public.bot_act_as(p_actor);
  if p_status not in ('active','paused') then raise exception 'Invalid ad status.'; end if;
  update public.teacher_ads set status=p_status,updated_at=now()
   where id=p_ad and user_id=p_actor returning * into v_row;
  if not found then raise exception 'Ad not found for your account.'; end if;
  return v_row;
end $$;

create or replace function public.bot_create_checkin(p_actor uuid,p_booking uuid)
returns table(session_id uuid,code text,expires_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  perform public.bot_act_as(p_actor);
  return query select * from public.create_lesson_checkin(p_booking);
end $$;

create or replace function public.bot_check_in(p_actor uuid,p_code text)
returns public.attendance_checkins language plpgsql security definer set search_path=public as $$
begin
  perform public.bot_act_as(p_actor);
  return public.check_in_with_code(p_code,null);
end $$;

create or replace function public.bot_confirm_attendance(p_actor uuid,p_checkin uuid,p_confirm boolean)
returns public.attendance_checkins language plpgsql security definer set search_path=public as $$
begin
  perform public.bot_act_as(p_actor);
  return public.confirm_attendance(p_checkin,p_confirm);
end $$;

create or replace function public.bot_add_child(p_actor uuid,p_name text,p_grade text)
returns public.children language plpgsql security definer set search_path=public as $$
declare v_row public.children;
begin
  perform public.bot_act_as(p_actor);
  if not exists(select 1 from public.profiles where id=p_actor and role='parent') then
    raise exception 'Only parents add children.';
  end if;
  insert into public.children(parent_id,name,grade,subjects,consent)
  values(p_actor,trim(p_name),trim(coalesce(p_grade,'')),'[]'::jsonb,'parent')
  returning * into v_row;
  return v_row;
end $$;

do $$ declare fn text;
begin
  foreach fn in array array[
    'bot_act_as(uuid)',
    'bot_create_booking(uuid,uuid,uuid,uuid,text,date,text,text,text,numeric,text)',
    'bot_submit_payment(uuid,uuid,text,text)',
    'bot_teacher_decide_booking(uuid,uuid,boolean,text)',
    'bot_cancel_booking(uuid,uuid)',
    'bot_decide_payment(uuid,uuid,boolean,text)',
    'bot_decide_teacher(uuid,uuid,boolean,text)',
    'bot_create_ad(uuid,text,text,text,int,text,text,text,text,int,text[])',
    'bot_set_ad_status(uuid,uuid,text)',
    'bot_create_checkin(uuid,uuid)',
    'bot_check_in(uuid,text)',
    'bot_confirm_attendance(uuid,uuid,boolean)',
    'bot_add_child(uuid,text,text)']
  loop
    execute format('revoke all on function public.%s from public,anon,authenticated',fn);
    execute format('grant execute on function public.%s to service_role',fn);
  end loop;
end $$;
