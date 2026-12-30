-- Teacher verification documents (private) + review workflow.
-- Teachers complete their profile, upload ID front/back, a selfie holding
-- their ID and a CV (certificates optional), then submit for review.
-- Only staff can verify/reject (reject needs a reason); decisions are
-- audit-logged and notify the teacher in-app + Telegram queue.
-- Documents live in a PRIVATE bucket: own-folder + staff read only,
-- viewed through short-lived signed URLs. Never public.
-- teachers.verified stays the public-visibility flag (only verified
-- teachers/ads are public) and is kept in sync with verification_status.

-- ---------- teachers: verification state ----------
alter table public.teachers
  add column if not exists verification_status text not null default 'missing'
    check (verification_status in ('missing','pending','verified','rejected')),
  add column if not exists verification_rejection_reason text,
  add column if not exists verification_submitted_at timestamptz,
  add column if not exists verification_reviewed_at timestamptz,
  add column if not exists verification_reviewed_by uuid
    references public.profiles (id) on delete set null;

update public.teachers
   set verification_status = case when verified then 'verified' else 'missing' end
 where verification_status = 'missing' and verified;

alter table public.teachers
  drop constraint if exists teachers_verified_matches_status;
alter table public.teachers
  add constraint teachers_verified_matches_status
  check (verified = (verification_status = 'verified'));

create index if not exists teachers_verification_status_idx
  on public.teachers (verification_status, verification_submitted_at);

-- ---------- private storage bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-documents', 'teacher-documents', false, 10485760,
        array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Own folder (<auth.uid()>/...) read/write; staff read (signed URLs) + delete.
drop policy if exists "teacher documents own read" on storage.objects;
create policy "teacher documents own read" on storage.objects for select
  to authenticated
  using (bucket_id = 'teacher-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists "teacher documents own insert" on storage.objects;
create policy "teacher documents own insert" on storage.objects for insert
  to authenticated
  with check (bucket_id = 'teacher-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.caller_role() = 'teacher');
drop policy if exists "teacher documents own update" on storage.objects;
create policy "teacher documents own update" on storage.objects for update
  to authenticated
  using (bucket_id = 'teacher-documents'
    and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'teacher-documents'
    and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "teacher documents own delete" on storage.objects;
create policy "teacher documents own delete" on storage.objects for delete
  to authenticated
  using (bucket_id = 'teacher-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

-- ---------- teacher_documents table ----------
create table if not exists public.teacher_documents (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  doc_type text not null
    check (doc_type in ('id_front','id_back','selfie_id','cv','certificate','other')),
  storage_path text not null unique,
  file_name text not null default '' check (char_length(file_name) <= 255),
  mime_type text not null
    check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  status text not null default 'uploaded'
    check (status in ('uploaded','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (storage_path like teacher_id::text || '/%')
);
-- One current file per required slot; certificates/other may be many.
create unique index if not exists teacher_documents_singleton_uidx
  on public.teacher_documents (teacher_id, doc_type)
  where doc_type in ('id_front','id_back','selfie_id','cv');
create index if not exists teacher_documents_teacher_idx
  on public.teacher_documents (teacher_id, doc_type, created_at desc);

alter table public.teacher_documents enable row level security;
revoke all on public.teacher_documents from public, anon;
grant select, insert, update, delete on public.teacher_documents to authenticated;

drop policy if exists "teacher_documents own read" on public.teacher_documents;
create policy "teacher_documents own read" on public.teacher_documents
  for select to authenticated
  using (teacher_id = auth.uid() or public.is_staff());
drop policy if exists "teacher_documents own insert" on public.teacher_documents;
create policy "teacher_documents own insert" on public.teacher_documents
  for insert to authenticated
  with check (teacher_id = auth.uid() and public.caller_role() = 'teacher'
    and status = 'uploaded');
drop policy if exists "teacher_documents own update" on public.teacher_documents;
create policy "teacher_documents own update" on public.teacher_documents
  for update to authenticated
  using (teacher_id = auth.uid() or public.is_staff())
  with check (public.is_staff()
    or (teacher_id = auth.uid() and status = 'uploaded'));
drop policy if exists "teacher_documents own delete" on public.teacher_documents;
create policy "teacher_documents own delete" on public.teacher_documents
  for delete to authenticated
  using (teacher_id = auth.uid() or public.is_staff());

-- Cap optional documents so the private bucket cannot be abused as storage.
create or replace function public.guard_teacher_document()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.doc_type in ('certificate','other') then
    if (select count(*) from public.teacher_documents
         where teacher_id = new.teacher_id and doc_type = new.doc_type) >= 10 then
      raise exception 'Too many % documents (max 10).', new.doc_type
        using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.guard_teacher_document() from public, anon, authenticated;
drop trigger if exists guard_teacher_document on public.teacher_documents;
create trigger guard_teacher_document
  before insert or update on public.teacher_documents
  for each row execute function public.guard_teacher_document();

-- ---------- guard: verification fields + material edits ----------
-- Extends the existing guard: teachers cannot set their own status/reason/
-- review fields (only the RPCs below, via a transaction-local flag, or
-- staff). A verified teacher materially editing public claims or documents
-- goes back to pending re-review (verified=false, so ads/directory hide
-- until staff re-verify). Staff direct verified toggles stay in sync.
create or replace function public.guard_teacher_verification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('abqi.verification_rpc', true), '') = '1' then
    return new;
  end if;
  if auth.uid() is null or auth.role() = 'service_role' then
    -- Keep the pair consistent for service-role writes too.
    new.verified := (new.verification_status = 'verified');
    return new;
  end if;
  if public.is_staff() then
    if tg_op = 'UPDATE' and new.verified is distinct from old.verified
       and new.verification_status is not distinct from old.verification_status then
      new.verification_status := case when new.verified then 'verified' else 'missing' end;
      if new.verified then new.verification_rejection_reason := null; end if;
    else
      new.verified := (new.verification_status = 'verified');
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.verified, false) then
      raise exception 'Only admin/owner can verify a teacher.' using errcode = '42501';
    end if;
    new.verification_status := 'missing';
    new.verification_rejection_reason := null;
    new.verification_submitted_at := null;
    new.verification_reviewed_at := null;
    new.verification_reviewed_by := null;
    new.rating := 0; new.reviews := 0;
    return new;
  end if;
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id then
    raise exception 'Teacher listing owner cannot be changed.' using errcode = '42501';
  end if;
  if new.verified is distinct from old.verified
     or new.verification_status is distinct from old.verification_status
     or new.verification_rejection_reason is distinct from old.verification_rejection_reason
     or new.verification_submitted_at is distinct from old.verification_submitted_at
     or new.verification_reviewed_at is distinct from old.verification_reviewed_at
     or new.verification_reviewed_by is distinct from old.verification_reviewed_by then
    raise exception 'Only admin/owner can change teacher verification.'
      using errcode = '42501';
  end if;
  if (new.rating is distinct from old.rating or new.reviews is distinct from old.reviews)
     and pg_trigger_depth() <= 1 then
    raise exception 'Teacher rating comes from real reviews only.' using errcode = '42501';
  end if;
  if old.verified and (
       new.name is distinct from old.name or new.subjects is distinct from old.subjects
    or new.grades is distinct from old.grades or new.price_etb is distinct from old.price_etb
    or new.price_type is distinct from old.price_type
    or new.qualifications is distinct from old.qualifications
    or new.certifications is distinct from old.certifications
    or new.experience_years is distinct from old.experience_years
    or new.headline is distinct from old.headline or new.bio is distinct from old.bio
    or new.languages is distinct from old.languages
    or new.cv_url is distinct from old.cv_url
    or new.intro_video_url is distinct from old.intro_video_url) then
    new.verified := false;
    new.verification_status := 'pending';
    new.verification_submitted_at := now();
    new.verification_rejection_reason := null;
    begin
      perform public.notify_staff('verification',
        'Teacher re-verification needed',
        coalesce(nullif(new.name, ''), 'A verified teacher')
          || ' changed their public profile and needs re-review.',
        '/admin/teachers', null, 'teacher_verification_pending',
        'የመምህር እንደገና ማረጋገጫ ያስፈልጋል',
        'የተረጋገጠ መምህር መገለጫውን ቀይሯል፤ እንደገና መገምገም ያስፈልጋል።');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
drop trigger if exists guard_teacher_verification on public.teachers;
create trigger guard_teacher_verification
  before insert or update on public.teachers
  for each row execute function public.guard_teacher_verification();

-- ---------- document changes move the review state ----------
-- Replacing/adding documents after rejection resubmits (pending) once the
-- required set is complete; changing documents while verified sends the
-- teacher back to pending re-review; removing a required document while
-- pending/verified returns to missing. Uploading while missing stays
-- missing until the teacher explicitly submits.
create or replace function public.sync_teacher_verification_on_document()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_teacher uuid := coalesce(new.teacher_id, old.teacher_id);
  v_row public.teachers;
  v_required integer;
  v_next text;
begin
  if coalesce(current_setting('abqi.verification_rpc', true), '') = '1' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE'
     and new.storage_path is not distinct from old.storage_path
     and new.doc_type is not distinct from old.doc_type
     and new.file_name is not distinct from old.file_name
     and new.mime_type is not distinct from old.mime_type
     and new.size_bytes is not distinct from old.size_bytes then
    return new;
  end if;
  select * into v_row from public.teachers
   where user_id = v_teacher for update;
  if not found then return coalesce(new, old); end if;
  select count(distinct doc_type) into v_required
    from public.teacher_documents
   where teacher_id = v_teacher
     and doc_type in ('id_front','id_back','selfie_id','cv');

  v_next := v_row.verification_status;
  if v_required < 4 and v_row.verification_status in ('pending','verified') then
    v_next := 'missing';
  elsif v_required >= 4 and tg_op in ('INSERT','UPDATE')
        and v_row.verification_status in ('rejected','verified') then
    v_next := 'pending';
  end if;

  if v_next is distinct from v_row.verification_status
     or (v_next = 'pending' and tg_op in ('INSERT','UPDATE')) then
    perform set_config('abqi.verification_rpc', '1', true);
    update public.teachers set
      verification_status = v_next,
      verified = (v_next = 'verified'),
      verification_submitted_at = case when v_next = 'pending'
        then now() else verification_submitted_at end,
      verification_rejection_reason = case when v_next = 'pending'
        then null else verification_rejection_reason end,
      updated_at = now()
     where user_id = v_teacher;
    perform set_config('abqi.verification_rpc', '0', true);
    if v_next = 'pending'
       and v_row.verification_status in ('rejected','verified') then
      begin
        perform public.notify_staff('verification',
          'Teacher verification to review',
          coalesce(nullif(v_row.name, ''), 'A teacher')
            || ' updated their documents and is waiting for review.',
          '/admin/teachers', null, 'teacher_verification_pending',
          'የሚገመገም የመምህር ማረጋገጫ',
          'መምህር ሰነዶቹን አዘምኗል፤ ግምገማ እየጠበቀ ነው።');
      exception when others then null;
      end;
    end if;
  end if;
  return coalesce(new, old);
end $$;
revoke all on function public.sync_teacher_verification_on_document()
  from public, anon, authenticated;
drop trigger if exists sync_teacher_verification_on_document
  on public.teacher_documents;
create trigger sync_teacher_verification_on_document
  after insert or update or delete on public.teacher_documents
  for each row execute function public.sync_teacher_verification_on_document();

-- Verification notifications get their own kind.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking','payment','lesson','payout','need','support',
                  'system','verification'));

-- ---------- submit for review (teacher) ----------
create or replace function public.submit_teacher_verification()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.teachers;
  v_missing text[] := '{}';
begin
  if v_uid is null or public.caller_role() <> 'teacher' then
    raise exception 'Only teachers can submit for verification.'
      using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles
              where id = v_uid and coalesce(is_disabled, false)) then
    raise exception 'This account is disabled.' using errcode = '42501';
  end if;
  select * into v_row from public.teachers where user_id = v_uid for update;
  if not found then
    raise exception 'Complete your teacher profile first, then submit.';
  end if;
  if v_row.verification_status = 'verified' then
    raise exception 'You are already verified.';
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
                  where teacher_id = v_uid and doc_type = 'id_front') then
    v_missing := array_append(v_missing, 'ID front');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = v_uid and doc_type = 'id_back') then
    v_missing := array_append(v_missing, 'ID back');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = v_uid and doc_type = 'selfie_id') then
    v_missing := array_append(v_missing, 'selfie holding ID');
  end if;
  if not exists (select 1 from public.teacher_documents
                  where teacher_id = v_uid and doc_type = 'cv') then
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
   where user_id = v_uid
   returning * into v_row;
  perform set_config('abqi.verification_rpc', '0', true);

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (v_uid, 'teacher_verification_submitted', v_uid,
          jsonb_build_object('teacher_name', v_row.name));
  begin
    perform public.notify_staff('verification',
      'Teacher verification to review',
      coalesce(nullif(v_row.name, ''), 'A teacher')
        || ' submitted ID, selfie and CV for verification.',
      '/admin/teachers', null, 'teacher_verification_pending',
      'የሚገመገም የመምህር ማረጋገጫ',
      'መምህር መታወቂያ፣ ሴልፊ እና ሲቪ ለማረጋገጫ ልኳል።');
  exception when others then null;
  end;
  return jsonb_build_object('status', 'pending',
    'submitted_at', v_row.verification_submitted_at);
end $$;
revoke all on function public.submit_teacher_verification() from public, anon;
grant execute on function public.submit_teacher_verification() to authenticated;

-- ---------- decide (staff only; reject needs a reason) ----------
create or replace function public.decide_teacher_verification(
  p_teacher_id uuid, p_approve boolean, p_reason text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row public.teachers;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only admin/owner can verify or reject teachers.'
      using errcode = '42501';
  end if;
  if auth.uid() = p_teacher_id then
    raise exception 'You cannot decide your own verification.'
      using errcode = '42501';
  end if;
  if not p_approve and char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Give a reason when rejecting a teacher.';
  end if;
  select * into v_row from public.teachers
   where user_id = p_teacher_id for update;
  if not found then raise exception 'Teacher profile not found.'; end if;
  if p_approve and v_row.verification_status <> 'pending' then
    raise exception 'Only a submitted (pending) teacher can be verified. Current status: %.',
      v_row.verification_status;
  end if;
  if not p_approve
     and v_row.verification_status not in ('pending','verified') then
    raise exception 'Only a pending or verified teacher can be rejected. Current status: %.',
      v_row.verification_status;
  end if;
  if p_approve and (
       select count(distinct doc_type) from public.teacher_documents
        where teacher_id = p_teacher_id
          and doc_type in ('id_front','id_back','selfie_id','cv')) < 4 then
    raise exception 'Required documents are missing; cannot verify.';
  end if;

  perform set_config('abqi.verification_rpc', '1', true);
  update public.teachers set
    verification_status = case when p_approve then 'verified' else 'rejected' end,
    verified = p_approve,
    verification_rejection_reason = case when p_approve then null
      else trim(p_reason) end,
    verification_reviewed_at = now(),
    verification_reviewed_by = auth.uid(),
    updated_at = now()
   where user_id = p_teacher_id
   returning * into v_row;

  update public.teacher_documents
     set status = case when p_approve then 'accepted' else 'uploaded' end,
         updated_at = now()
   where teacher_id = p_teacher_id;
  perform set_config('abqi.verification_rpc', '0', true);

  insert into public.admin_audit_log (actor_id, action, target_id, detail)
  values (auth.uid(),
          case when p_approve then 'teacher_verified'
               else 'teacher_verification_rejected' end,
          p_teacher_id,
          jsonb_build_object('teacher_name', v_row.name,
            'reason', case when p_approve then null else trim(p_reason) end));

  begin
    if p_approve then
      perform public.notify_user(p_teacher_id, 'verification',
        'You are verified on Abqi ✅',
        'Your documents were approved. Your profile and course ads are now public — post your first ad.',
        '/ads', null, 'teacher_verified',
        'በአብቂ ተረጋግጠዋል ✅',
        'ሰነዶችዎ ጸድቀዋል። መገለጫዎ እና የማስታወቂያዎችዎ አሁን ለህዝብ ይታያሉ — የመጀመሪያ ማስታወቂያዎን ይለጥፉ።');
    else
      perform public.notify_user(p_teacher_id, 'verification',
        'Verification needs attention',
        'Admin could not verify you yet: ' || trim(p_reason)
          || ' Fix it and upload again — your documents stay private.',
        '/teacher-verification', null, 'teacher_verification_rejected',
        'ማረጋገጫዎ ትኩረት ይፈልጋል',
        'አስተዳዳሪው ገና ማረጋገጥ አልቻለም፤ ምክንያቱን በማረጋገጫ ገጽዎ ላይ ይመልከቱ፣ አስተካክለው እንደገና ይስቀሉ። ሰነዶችዎ የግል ሆነው ይቆያሉ።');
    end if;
  exception when others then null;
  end;
  return jsonb_build_object('status', v_row.verification_status,
    'verified', v_row.verified);
end $$;
revoke all on function public.decide_teacher_verification(uuid, boolean, text)
  from public, anon;
grant execute on function public.decide_teacher_verification(uuid, boolean, text)
  to authenticated;
