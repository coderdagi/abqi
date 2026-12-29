-- Student/learner books for self: child_id null, child_name = own name.
-- Parent must still select one of their own children.
alter table public.bookings alter column child_id drop not null;

do $$
declare
  def text;
begin
  select pg_get_functiondef(oid) into def
    from pg_proc where proname = 'guard_booking_payment'
      and pronamespace = 'public'::regnamespace;
  if def is null then raise exception 'guard_booking_payment missing'; end if;
  if def like '%v_role%' then return; end if; -- already applied
  def := replace(def,
    'v_child_name text; v_teacher_name text; v_teacher_price int;',
    'v_child_name text; v_teacher_name text; v_teacher_price int; v_role text; v_self_name text;');
  def := replace(def, $old$
      select name into v_child_name from public.children
       where id=new.child_id and parent_id=new.parent_id;
      if v_child_name is null then
        raise exception 'Child must belong to the booking parent/student.';
      end if;$old$, $new$
      select role, name into v_role, v_self_name from public.profiles
       where id = new.parent_id;
      if v_role = 'parent' then
        select name into v_child_name from public.children
         where id = new.child_id and parent_id = new.parent_id;
        if v_child_name is null then
          raise exception 'Parent must choose one of their own children.';
        end if;
      elsif v_role = 'learner' then
        new.child_id := null;
        v_child_name := coalesce(nullif(trim(v_self_name), ''), 'Student');
      else
        raise exception 'Only a student or parent can request a lesson.';
      end if;$new$);
  if def not like '%v_role%' then
    raise exception 'guard_booking_payment patch did not apply';
  end if;
  execute def;
end $$;
