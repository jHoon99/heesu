-- 학부모 화면: 출결이나 숙제 결과가 하나라도 있는 수업만 보여요.
-- 원장이 "오늘 수업 추가"만 눌러 둔 빈 수업이 안내문·출결 목록 맨 위에 "미입력"으로 올라오던 것을 막아요.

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
       -- 출결이나 숙제 결과를 하나라도 적은 수업만. 만들기만 한 수업(아직 수업 전)은 학부모에게 안 보여요.
       and (exists (select 1 from public.attendance a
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
