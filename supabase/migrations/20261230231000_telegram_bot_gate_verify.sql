-- Telegram bot: /start group gate + teacher verification via bot.
--
-- The webhook (service role) checks @abqiet membership with getChatMember
-- before showing Mini App buttons, and runs a /verify conversation whose
-- state lives here. Sessions are service-role only: RLS is enabled with
-- no policies for anon/authenticated, and grants are revoked, so no client
-- can read or forge another teacher's verification conversation.

create table if not exists public.telegram_bot_sessions (
  telegram_id bigint primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  flow text not null default 'verify' check (flow in ('verify')),
  step text not null,
  data jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null default (now() + interval '60 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists telegram_bot_sessions_expires_idx
  on public.telegram_bot_sessions (expires_at);
create index if not exists telegram_bot_sessions_profile_idx
  on public.telegram_bot_sessions (profile_id);

alter table public.telegram_bot_sessions enable row level security;
revoke all on public.telegram_bot_sessions from public, anon, authenticated;
-- No policies on purpose: only the service role (webhook) can use it.

-- Submit-for-review for the bot flow. Mirrors submit_teacher_verification()
-- validation, but takes the teacher id because the webhook acts with the
-- service role for the Telegram-linked account it already authenticated
-- (webhook secret + telegram_id -> profile). Service-role only: clients
-- cannot call it for themselves or anyone else. Idempotent when already
-- pending (duplicate submit returns the pending status). The bot never
-- verifies: this only reaches 'pending' for admin review.
create or replace function public.submit_teacher_verification_bot(p_teacher_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row public.teachers;
  v_missing text[] := '{}';
begin
  if not exists (select 1 from public.profiles
                  where id = p_teacher_id and role = 'teacher'
                    and coalesce(is_disabled, false) = false) then
    raise exception 'Only an enabled teacher account can submit for verification.'
      using errcode = '42501';
  end if;
  select * into v_row from public.teachers where user_id = p_teacher_id for update;
  if not found then
    raise exception 'Complete your teacher profile first, then submit.';
  end if;
  if v_row.verification_status = 'verified' then
    return jsonb_build_object('status', 'verified', 'already', true);
  end if;
  if v_row.verification_status = 'pending' then
    return jsonb_build_object('status', 'pending', 'already', true,
      'submitted_at', v_row.verification_submitted_at);
  end if;
  if char_length(trim(coalesce(v_row.name, ''))) < 2 then
    v_missing := array_append(v_missing, 'full name');
  end if;
  if coalesce(jsonb_array_length(v_row.subjects), 0) = 0 then
    v_missing := array_append(v_missing, 'subjects');
  end if;
  if trim(coalesce(v_row.grades, '')) = '' then
    v_missing := array_append(v_missing, 'grades');
  end if;
  if char_length(trim(coalesce(v_row.bio, ''))) < 20 then
    v_missing := array_append(v_missing, 'bio (at least 20 characters)');
  end if;
  if trim(coalesce(v_row.area, '')) = '' then
    v_missing := array_append(v_missing, 'area');
  end if;
  if not (coalesce(v_row.online, false) or coalesce(v_row.in_person, false)) then
    v_missing := array_append(v_missing, 'online or in-person format');
  end if;
  if v_row.price_etb is null or v_row.price_etb < 0
     or coalesce(v_row.price_type, '') = '' then
    v_missing := array_append(v_missing, 'price and price type');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = p_teacher_id and doc_type = 'id_front') then
    v_missing := array_append(v_missing, 'ID front');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = p_teacher_id and doc_type = 'id_back') then
    v_missing := array_append(v_missing, 'ID back');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = p_teacher_id and doc_type = 'selfie_id') then
    v_missing := array_append(v_missing, 'selfie holding ID');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = p_teacher_id and doc_type = 'cv') then
    v_missing := array_append(v_missing, 'CV');
  end if;
  if array_length(v_missing, 1) > 0 then
    raise exception 'Still missing: %.', array_to_string(v_missing, ', ');
  end if;

  perform set_config('abqi.verification_rpc', '1', true);
  update public.teachers set
    verification_status = 'pending',
    verified = false,
    verification_submitted_at = now(),
    verification_rejection_reason = null,
    updated_at = now()
   where user_id = p_teacher_id
   returning * into v_row;
  perform set_config('abqi.verification_rpc', '0', true);

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (p_teacher_id, 'teacher_verification_submitted', p_teacher_id,
          jsonb_build_object('teacher_name', v_row.name, 'via', 'telegram_bot'));
  begin
    perform public.notify_staff('verification',
      'Teacher verification to review',
      coalesce(nullif(v_row.name, ''), 'A teacher')
        || ' submitted ID, selfie and CV for verification via the Telegram bot.',
      '/admin/teachers', null, 'teacher_verification_pending',
      'የሚገመገም የመምህር ማረጋገጫ',
      'መምህር በመታወቂያ፣ ሴልፊ እና ሲቪ በቴሌግራም ቦት ለማረጋገጫ ልኳል።');
  exception when others then null;
  end;
  return jsonb_build_object('status', 'pending', 'already', false,
    'submitted_at', v_row.verification_submitted_at);
end $$;
revoke all on function public.submit_teacher_verification_bot(uuid)
  from public, anon, authenticated;
grant execute on function public.submit_teacher_verification_bot(uuid)
  to service_role;
