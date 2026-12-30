-- Price type options: per hour / lesson / week / month / course.
-- Existing prices were per lesson, so that is the default/backfill.
-- Booking price_etb remains the TOTAL to pay (manual approval unchanged);
-- unit_price_etb + price_quantity record how the total was calculated.

alter table public.teachers
  add column if not exists price_type text not null default 'lesson'
  check (price_type in ('hour','lesson','week','month','course'));

alter table public.teacher_ads
  add column if not exists price_type text not null default 'lesson'
  check (price_type in ('hour','lesson','week','month','course'));

alter table public.bookings
  add column if not exists price_type text not null default 'lesson'
    check (price_type in ('hour','lesson','week','month','course')),
  add column if not exists unit_price_etb integer,
  add column if not exists price_quantity numeric not null default 1
    check (price_quantity > 0 and price_quantity <= 100),
  add column if not exists ad_id uuid references public.teacher_ads(id) on delete set null;

update public.bookings set unit_price_etb = price_etb where unit_price_etb is null;

create index if not exists bookings_ad_id_idx on public.bookings(ad_id);

-- Patch guard_booking_payment: validate total = unit x quantity against
-- the teacher's price/type, or the course ad's price/type when ad_id set.
-- Also make the new price fields immutable on update like price_etb.
do $$
declare def text;
begin
  select pg_get_functiondef(oid) into def
    from pg_proc where proname = 'guard_booking_payment'
      and pronamespace = 'public'::regnamespace;
  if def is null then raise exception 'guard_booking_payment missing'; end if;
  if def like '%v_price_type%' then return; end if; -- already applied

  def := replace(def,
    'v_child_name text; v_teacher_name text; v_teacher_price int; v_role text; v_self_name text;',
    'v_child_name text; v_teacher_name text; v_teacher_price int; v_role text; v_self_name text; v_price_type text; v_ad_price int; v_ad_type text; v_ad_teacher uuid;');

  def := replace(def, $old$
      select t.name, t.price_etb into v_teacher_name, v_teacher_price
        from public.teachers t join public.profiles p on p.id=t.user_id
       where t.user_id=new.teacher_id and t.verified
         and p.role='teacher' and coalesce(p.is_disabled,false)=false;
      if v_teacher_name is null then
        raise exception 'Teacher must be a verified teacher.';
      end if;
      if new.price_etb is null or new.price_etb <= 0 or new.price_etb > 100000
         or (v_teacher_price > 0 and new.price_etb <> v_teacher_price) then
        raise exception 'Booking price must match the teacher price.';
      end if;$old$, $new$
      select t.name, t.price_etb, coalesce(t.price_type,'lesson')
        into v_teacher_name, v_teacher_price, v_price_type
        from public.teachers t join public.profiles p on p.id=t.user_id
       where t.user_id=new.teacher_id and t.verified
         and p.role='teacher' and coalesce(p.is_disabled,false)=false;
      if v_teacher_name is null then
        raise exception 'Teacher must be a verified teacher.';
      end if;
      -- Booking from a course ad: price comes from the ad instead.
      if new.ad_id is not null then
        select a.price_etb, coalesce(a.price_type,'lesson'), a.user_id
          into v_ad_price, v_ad_type, v_ad_teacher
          from public.teacher_ads a
         where a.id = new.ad_id and a.status = 'active';
        if v_ad_teacher is null or v_ad_teacher <> new.teacher_id then
          raise exception 'Course ad must belong to the booking teacher.';
        end if;
        v_teacher_price := v_ad_price;
        v_price_type := v_ad_type;
      end if;
      new.price_type := coalesce(nullif(new.price_type,''), 'lesson');
      new.price_quantity := coalesce(new.price_quantity, 1);
      new.unit_price_etb := coalesce(new.unit_price_etb, v_teacher_price);
      if new.price_quantity <= 0 or new.price_quantity > 100
         or (new.price_type <> 'hour' and new.price_quantity <> floor(new.price_quantity)) then
        raise exception 'Choose a valid quantity for this price type.';
      end if;
      if new.price_etb is null or new.price_etb <= 0 or new.price_etb > 1000000
         or new.price_type <> v_price_type
         or (v_teacher_price > 0 and (new.unit_price_etb <> v_teacher_price
             or new.price_etb <> round(v_teacher_price * new.price_quantity))) then
        raise exception 'Booking price must match the teacher/ad price and quantity.';
      end if;$new$);

  def := replace(def, $old$
       new.price_etb is distinct from old.price_etb
    or new.parent_id is distinct from old.parent_id$old$, $new$
       new.price_etb is distinct from old.price_etb
    or new.unit_price_etb is distinct from old.unit_price_etb
    or new.price_type is distinct from old.price_type
    or new.price_quantity is distinct from old.price_quantity
    or new.ad_id is distinct from old.ad_id
    or new.parent_id is distinct from old.parent_id$new$);

  if def not like '%v_price_type%' then
    raise exception 'guard_booking_payment price-type patch did not apply';
  end if;
  execute def;
end $$;

-- Group announcements show the real price type.
create or replace function public.price_type_suffix(p_type text)
returns text language sql immutable as $$
  select case coalesce(p_type,'lesson')
    when 'hour' then 'hour' when 'week' then 'week'
    when 'month' then 'month' when 'course' then 'course'
    else 'lesson' end
$$;

do $$
declare def text; fn text;
begin
  foreach fn in array array['announce_teacher_ad','announce_teacher_verified'] loop
    select pg_get_functiondef(oid) into def
      from pg_proc where proname = fn and pronamespace = 'public'::regnamespace;
    if def is null then continue; end if;
    def := replace(def,
      $old$|| ' · ETB ' || new.price_etb || ' / ' || new.duration_minutes || ' min'$old$,
      $new$|| ' · ETB ' || new.price_etb || ' / ' || public.price_type_suffix(new.price_type)$new$);
    def := replace(def,
      $old$|| ' · ETB ' || v_ad.price_etb || ' / ' || v_ad.duration_minutes || ' min'$old$,
      $new$|| ' · ETB ' || v_ad.price_etb || ' / ' || public.price_type_suffix(v_ad.price_type)$new$);
    def := replace(def,
      $old$|| E'\nETB ' || coalesce(new.price_etb, 0) || ' / lesson'$old$,
      $new$|| E'\nETB ' || coalesce(new.price_etb, 0) || ' / ' || public.price_type_suffix(new.price_type)$new$);
    execute def;
  end loop;
end $$;

-- Fix pre-existing bug found in testing: teachers.subjects is jsonb, so
-- announce_teacher_verified used array_length() and verifying a teacher
-- would fail. Use jsonb helpers.
do $$
declare def text;
begin
  select pg_get_functiondef(oid) into def from pg_proc
   where proname='announce_teacher_verified' and pronamespace='public'::regnamespace;
  if def is null or def not like '%coalesce(array_length%' then return; end if;
  def := replace(def,
    $old$case when coalesce(array_length(new.subjects,1),0) > 0
           then E'\nSubjects: ' || array_to_string(new.subjects[1:5], ', ')$old$,
    $new$case when coalesce(jsonb_array_length(new.subjects),0) > 0
           then E'\nSubjects: ' || (select string_agg(x, ', ') from (select jsonb_array_elements_text(new.subjects) as x limit 5) s)$new$);
  if def like '%coalesce(array_length%' then raise exception 'announce patch failed'; end if;
  execute def;
end $$;
