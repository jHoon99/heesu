-- 학부모 안내문 첫 줄을 원장이 직접 써요: site_content.legal.notice_greeting (80자까지, 빈 값이면 기본 인사).
-- guardian_view가 greeting으로 같이 내려 줘서 학부모 링크 화면도 같은 첫 줄을 써요.

create or replace function private.check_site_content()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v jsonb := new.value;
  item jsonb;
  k text;
  fv jsonb;
  msg constant text := '랜딩 내용 형식이 맞지 않아요. 새로고침한 뒤 다시 저장해 주세요.';
begin
  if pg_catalog.octet_length(v::text) > 8192 then
    raise exception '%', msg;
  end if;
  if exists (
    select 1
      from pg_catalog.jsonb_path_query(v, 'strict $.** ? (@.type() == "string")') s
     where (s #>> '{}') ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
  ) then
    raise exception '%', msg;
  end if;

  if new.key = 'points_goal' then
    if pg_catalog.jsonb_typeof(v) <> 'number'
       or (v #>> '{}')::numeric <> pg_catalog.trunc((v #>> '{}')::numeric)
       or (v #>> '{}')::numeric not between 1 and 10000 then
      raise exception '%', msg;
    end if;
  elsif new.key = 'classes' then
    if pg_catalog.jsonb_typeof(v) <> 'array' or pg_catalog.jsonb_array_length(v) > 10 then
      raise exception '%', msg;
    end if;
    for item in select e from pg_catalog.jsonb_array_elements(v) e loop
      if pg_catalog.jsonb_typeof(item) <> 'object' then
        raise exception '%', msg;
      end if;
      for k, fv in select e.key, e.value from pg_catalog.jsonb_each(item) e loop
        if k in ('name', 'grades', 'schedule') then
          if pg_catalog.jsonb_typeof(fv) not in ('string', 'null') then
            raise exception '%', msg;
          end if;
        elsif k = 'capacity' then
          if pg_catalog.jsonb_typeof(fv) = 'null' then
            null;
          elsif pg_catalog.jsonb_typeof(fv) <> 'number'
                or (fv #>> '{}')::numeric <> pg_catalog.trunc((fv #>> '{}')::numeric)
                or (fv #>> '{}')::numeric not between 1 and 50 then
            raise exception '%', msg;
          end if;
        else
          raise exception '%', msg;
        end if;
      end loop;
    end loop;
  elsif new.key = 'about' then
    if pg_catalog.jsonb_typeof(v) <> 'object' then
      raise exception '%', msg;
    end if;
    for k, fv in select e.key, e.value from pg_catalog.jsonb_each(v) e loop
      if k = 'intro' then
        if pg_catalog.jsonb_typeof(fv) = 'null' then
          null;
        elsif pg_catalog.jsonb_typeof(fv) <> 'string'
              or pg_catalog.char_length(fv #>> '{}') > 300 then
          raise exception '%', msg;
        end if;
      elsif k = 'items' then
        if pg_catalog.jsonb_typeof(fv) <> 'array' or pg_catalog.jsonb_array_length(fv) > 10 then
          raise exception '%', msg;
        end if;
        for item in select e from pg_catalog.jsonb_array_elements(fv) e loop
          if pg_catalog.jsonb_typeof(item) <> 'object'
             or pg_catalog.jsonb_typeof(item -> 'title') is distinct from 'string'
             or pg_catalog.jsonb_typeof(item -> 'url') is distinct from 'string'
             or exists (select 1 from pg_catalog.jsonb_object_keys(item) ik where ik not in ('title', 'url', 'teaser', 'image'))
             -- image는 site-images 버킷 안 경로(about/<uuid>.jpg|png|webp)만. 바깥 주소는 넣을 수 없다.
             or coalesce(pg_catalog.jsonb_typeof(item -> 'image'), 'null') not in ('string', 'null')
             or coalesce(item ->> 'image', 'about/00000000-0000-0000-0000-000000000000.jpg')
                !~ '^about/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
             or coalesce(pg_catalog.jsonb_typeof(item -> 'teaser'), 'null') not in ('string', 'null')
             or pg_catalog.char_length(coalesce(item ->> 'teaser', '')) > 120
             or pg_catalog.char_length(pg_catalog.regexp_replace(item ->> 'title', '^[[:space:]]+|[[:space:]]+$', '', 'g'))
                not between 1 and 40
             -- Postgres 정규식은 반복 횟수가 255까지라서 길이(https:// 뒤 1~500자)는 따로 잰다.
             or (item ->> 'url') !~ '^https://[^[:space:]<>"''\\]+$'
             or pg_catalog.char_length(item ->> 'url') > 508 then
            raise exception '%', msg;
          end if;
        end loop;
      else
        raise exception '%', msg;
      end if;
    end loop;
  else
    if pg_catalog.jsonb_typeof(v) <> 'object' then
      raise exception '%', msg;
    end if;
    for k, fv in select e.key, e.value from pg_catalog.jsonb_each(v) e loop
      if new.key = 'notice' and k = 'visible' then
        if pg_catalog.jsonb_typeof(fv) <> 'boolean' then
          raise exception '%', msg;
        end if;
      elsif (new.key = 'notice' and k in ('title', 'body'))
         or (new.key = 'tuition' and k in ('middle', 'high', 'note'))
         or (new.key = 'contact' and k = 'address')
         or (new.key = 'legal' and k in ('academy_name', 'registration_no', 'subjects', 'tuition_notice')) then
        if pg_catalog.jsonb_typeof(fv) not in ('string', 'null') then
          raise exception '%', msg;
        end if;
      elsif new.key = 'legal' and k = 'notice_greeting' then
        -- 학부모 안내문 첫 줄. 비우면 "안녕하세요, <학원 명칭>입니다."를 써요.
        if pg_catalog.jsonb_typeof(fv) = 'null' then
          null;
        elsif pg_catalog.jsonb_typeof(fv) <> 'string'
              or pg_catalog.char_length(fv #>> '{}') > 80 then
          raise exception '%', msg;
        end if;
      elsif new.key = 'contact' and k = 'phone' then
        if pg_catalog.jsonb_typeof(fv) = 'null' then
          null;
        elsif pg_catalog.jsonb_typeof(fv) <> 'string'
              or (fv #>> '{}') !~ '^0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}$' then
          raise exception '%', msg;
        end if;
      else
        raise exception '%', msg;
      end if;
    end loop;
  end if;
  return new;
end;
$$;

create or replace function public.guardian_view(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_student_id uuid;
  v_name text;
  v_academy text;
  v_greeting text;
  v_records jsonb;
  v_notices jsonb;
  v_tests jsonb;
begin
  if coalesce(current_setting('request.method', true), '') <> 'POST' then
    raise exception using errcode = 'P0001',
      message = '링크가 만료되었거나 올바르지 않아요. 학원에 새 링크를 요청해 주세요.';
  end if;

  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception '링크가 만료되었거나 올바르지 않아요. 학원에 새 링크를 요청해 주세요.';
  end if;

  select s.id, s.name into v_student_id, v_name
    from public.guardian_tokens g
    join public.students s on s.id = g.student_id
   where g.token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8'))
     and g.revoked_at is null
     and g.expires_at > now()
     and s.status <> 'left';
  if not found then
    raise exception '링크가 만료되었거나 올바르지 않아요. 학원에 새 링크를 요청해 주세요.';
  end if;

  select c.value ->> 'academy_name', c.value ->> 'notice_greeting' into v_academy, v_greeting
    from public.site_content c
   where c.key = 'legal';

  with target as (
    select se.id, se.date, c.name as class_name,
           se.homework_word, se.homework_grammar, se.homework_reading, se.parent_comment
      from public.sessions se
      join public.classes c on c.id = se.class_id
     where se.date between v_today - 27 and v_today
       and (exists (select 1 from public.class_members m
                     where m.class_id = se.class_id and m.student_id = v_student_id
                       and se.date >= (m.created_at at time zone 'Asia/Seoul')::date)
            or exists (select 1 from public.attendance a
                        where a.session_id = se.id and a.student_id = v_student_id)
            or exists (select 1 from public.homework_grades g
                        where g.session_id = se.id and g.student_id = v_student_id))
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
        'date', t.date,
        'class_name', t.class_name,
        'attendance', coalesce(a.status::text, 'none'),
        'homework_grade', g.homework_grade)
      order by t.date desc, t.class_name), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object(
        'date', t.date,
        'class_name', t.class_name,
        'word', g.word,
        'word_attempt', g.word_attempt,
        'homework_grade', g.homework_grade,
        'homework_text', g.homework_text,
        'attitude_grade', g.attitude_grade,
        'attitude_text', g.attitude_text,
        'homework_word', t.homework_word,
        'homework_grammar', t.homework_grammar,
        'homework_reading', t.homework_reading,
        'parent_comment', t.parent_comment)
      order by t.class_name) filter (where t.date = (select max(x.date) from target x)), '[]'::jsonb)
    into v_records, v_notices
    from target t
    left join public.attendance a on a.session_id = t.id and a.student_id = v_student_id
    left join public.homework_grades g on g.session_id = t.id and g.student_id = v_student_id;

  select coalesce(jsonb_agg(jsonb_build_object(
        'date', r.taken_on, 'kind', r.kind, 'title', r.title, 'score', r.score)
      order by r.taken_on desc, r.created_at desc), '[]'::jsonb)
    into v_tests
    from public.test_results r
   where r.student_id = v_student_id and r.taken_on between v_today - 27 and v_today;

  return jsonb_build_object(
    'name', v_name,
    'today', v_today,
    'academy_name', coalesce(v_academy, ''),
    'greeting', coalesce(v_greeting, ''),
    'notices', v_notices,
    'records', v_records,
    'tests', v_tests);
end;
$$;
revoke all on function public.guardian_view(text) from public, anon, authenticated, service_role;
grant execute on function public.guardian_view(text) to anon, authenticated;
