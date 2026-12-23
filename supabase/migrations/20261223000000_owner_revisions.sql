-- 원장 수정 요청 1단계: 수업 일지(교재·수업 내용·숙제를 단어/문법/독해로), 숙제 결과·등급, 등급 설명 문구, 학부모 안내문.
-- 공개 저장소: 이 파일은 누구나 읽는다는 전제로 쓴다.
-- 설계: docs/superpowers/specs/2026-12-23-owner-revisions.md §2.1·2.2·2.5·2.8·2.9
-- 검사: supabase/tests/07·08·13·19·21, 00_meta.test.sql
-- 지우는 것: sessions.summary·homework·homework_due, lesson_notes.needs_word_retest·needs_concept_review,
--           수업 메모 → 클리닉 트리거(private.sync_clinic_from_note), homework_checks의 포인트 트리거 둘.
-- 쓰기는 모두 원장(admins + aal2)만. service_role(Edge Function)은 이 테이블들을 쓰지 않으므로 권한을 주지 않는다.

-- ─── 1. 수업 일지 ────────────────────────────────────────────────────
-- 교재·수업 내용·숙제를 단어/문법/독해 칸으로 나눈다(각 500자, 줄바꿈·탭 허용, 그 밖 제어 문자 금지).
do $$
declare
  c text;
begin
  foreach c in array array[
    'book_word', 'book_grammar', 'book_reading',
    'content_word', 'content_grammar', 'content_reading',
    'homework_word', 'homework_grammar', 'homework_reading'] loop
    execute format(
      'alter table public.sessions add column %1$I text '
      'check (%1$I is null or (char_length(%1$I) <= 500 and %1$I !~ ''[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]''))', c);
  end loop;
end;
$$;
-- 학부모 코멘트: 반 전체 공통, 안내문 [comment] 칸.
alter table public.sessions add column parent_comment text
  check (parent_comment is null
         or (char_length(parent_comment) <= 1000 and parent_comment !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'));

-- 기존 글은 문법 칸으로 옮긴다. 새 칸은 500자라 그보다 긴 글은 앞 500자만 남는다.
update public.sessions
   set content_grammar = left(summary, 500),
       homework_grammar = left(homework, 500)
 where summary is not null or homework is not null;

alter table public.sessions
  drop column summary,
  drop column homework,
  drop column homework_due;

grant insert (book_word, book_grammar, book_reading, content_word, content_grammar, content_reading,
              homework_word, homework_grammar, homework_reading, parent_comment),
      update (book_word, book_grammar, book_reading, content_word, content_grammar, content_reading,
              homework_word, homework_grammar, homework_reading, parent_comment)
   on public.sessions to authenticated;

-- 숙제 제출: 숙제 칸 셋이 모두 비면 숙제가 없는 수업이다. 나머지는 그대로.
create or replace function public.submit_homework(p_session_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid := private.my_student_id();
  v_homework text;
  v_submitted_at timestamptz;
begin
  if v_student_id is null then
    raise exception '학생 계정으로 로그인해 주세요.';
  end if;

  select concat(s.homework_word, s.homework_grammar, s.homework_reading) into v_homework
    from public.sessions s
    join public.class_members m on m.class_id = s.class_id
   where s.id = p_session_id and m.student_id = v_student_id;
  if not found then
    raise exception '내 반 수업의 숙제만 제출할 수 있어요. 수업을 다시 골라 주세요.';
  end if;

  if v_homework ~ '^\s*$' then
    raise exception '숙제가 없는 수업이에요. 숙제가 있는 수업을 골라 주세요.';
  end if;

  insert into public.homework_checks (session_id, student_id, submitted_at)
  values (p_session_id, v_student_id, now())
  on conflict (session_id, student_id) do update
    set submitted_at = coalesce(public.homework_checks.submitted_at, excluded.submitted_at)
  returning submitted_at into v_submitted_at;
  return v_submitted_at;
end;
$$;
revoke all on function public.submit_homework(uuid) from public, anon, authenticated, service_role;
grant execute on function public.submit_homework(uuid) to authenticated;

-- ─── 2. 학생별 수업 메모: 한 줄 메모만 ─────────────────────────────────
-- 단어 재시험·개념 보완 체크는 없앤다(단어 결과는 homework_grades에 적는다).
drop trigger lesson_notes_sync_clinic on public.lesson_notes;
drop function private.sync_clinic_from_note();
alter table public.lesson_notes
  drop column needs_word_retest,
  drop column needs_concept_review;

-- ─── 3. 숙제 결과·등급 ───────────────────────────────────────────────
create type public.word_result as enum ('pass', 'fail');
create type public.homework_mark as enum ('o', 'tri', 'x');
create type public.grade_letter as enum ('A', 'B', 'C', 'F');

-- 한 수업 × 한 학생에 하나. 단어는 통과(1~5차)/미통과, 문법·독해·내신은 O/△/X,
-- 과제 수행·수업 태도는 등급 + 설명 한 줄(안내문에 그대로 들어간다).
create table public.homework_grades (
  session_id uuid references public.sessions on delete cascade,
  student_id uuid references public.students on delete cascade,
  word public.word_result,
  word_attempt smallint check (word_attempt between 1 and 5),
  grammar public.homework_mark,
  reading public.homework_mark,
  exam public.homework_mark,
  homework_grade public.grade_letter,
  homework_text text check (homework_text is null
                            or (char_length(btrim(homework_text)) between 1 and 80 and homework_text !~ '[[:cntrl:]]')),
  attitude_grade public.grade_letter,
  attitude_text text check (attitude_text is null
                            or (char_length(btrim(attitude_text)) between 1 and 80 and attitude_text !~ '[[:cntrl:]]')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, student_id),
  -- 차수는 통과일 때만, 통과면 꼭 있다.
  check ((word is not distinct from 'pass') = (word_attempt is not null)),
  -- 설명은 등급이 있을 때만.
  check (homework_text is null or homework_grade is not null),
  check (attitude_text is null or attitude_grade is not null)
);
alter table public.homework_grades enable row level security;
create index homework_grades_student_id_idx on public.homework_grades (student_id);

create trigger homework_grades_set_updated_at
  before update on public.homework_grades
  for each row execute function private.set_updated_at();
-- 그 수업의 반 학생만(출결·메모와 같은 검사).
create trigger homework_grades_check_member
  before insert or update of session_id, student_id on public.homework_grades
  for each row execute function private.check_session_member();

revoke all on public.homework_grades from anon, authenticated, service_role;
-- upsert라 insert·update 컬럼을 같게(on conflict do update set에 payload 컬럼이 다 들어간다). 삭제 없음(칸을 비워 저장).
grant select on public.homework_grades to authenticated;
grant insert (session_id, student_id, word, word_attempt, grammar, reading, exam,
              homework_grade, homework_text, attitude_grade, attitude_text),
      update (session_id, student_id, word, word_attempt, grammar, reading, exam,
              homework_grade, homework_text, attitude_grade, attitude_text)
   on public.homework_grades to authenticated;

create policy homework_grades_admin_select on public.homework_grades
  for select to authenticated using ((select private.is_admin()));
create policy homework_grades_admin_insert on public.homework_grades
  for insert to authenticated with check ((select private.is_admin()));
create policy homework_grades_admin_update on public.homework_grades
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- ─── 4. 등급 설명 문구 ───────────────────────────────────────────────
-- 원장이 등급 옆에 친 설명을 모아 두고 다음부터 골라 쓴다. 같은 문구는 한 번만, 쓸 때마다 used_at을 새로 찍는다.
create type public.grade_phrase_kind as enum ('homework', 'attitude');

create table public.grade_phrases (
  id uuid primary key default gen_random_uuid(),
  kind public.grade_phrase_kind not null,
  grade public.grade_letter not null,
  text text not null check (char_length(btrim(text)) between 1 and 80 and text !~ '[[:cntrl:]]'),
  used_at timestamptz not null default now(),
  unique (kind, grade, text)
);
alter table public.grade_phrases enable row level security;
create index grade_phrases_recent_idx on public.grade_phrases (kind, grade, used_at desc);

revoke all on public.grade_phrases from anon, authenticated, service_role;
-- 화면은 읽기·삭제만 한다. insert·update(used_at)는 아래 트리거가 원장 권한으로 쓴다.
grant select, delete on public.grade_phrases to authenticated;
grant insert (kind, grade, text), update (used_at) on public.grade_phrases to authenticated;

create policy grade_phrases_admin_select on public.grade_phrases
  for select to authenticated using ((select private.is_admin()));
create policy grade_phrases_admin_insert on public.grade_phrases
  for insert to authenticated with check ((select private.is_admin()));
create policy grade_phrases_admin_update on public.grade_phrases
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy grade_phrases_admin_delete on public.grade_phrases
  for delete to authenticated using ((select private.is_admin()));

-- 등급 설명을 저장하면 DB가 문구 목록에 넣는다(등급이나 글이 바뀐 칸만).
-- security invoker: 원장 권한(RLS·grant) 그대로 돈다. 원장만 homework_grades를 쓸 수 있다.
create function private.remember_grade_phrases()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.homework_text is not null
     and (tg_op = 'INSERT' or (old.homework_grade, old.homework_text) is distinct from (new.homework_grade, new.homework_text)) then
    insert into public.grade_phrases (kind, grade, text)
    values ('homework', new.homework_grade, new.homework_text)
    on conflict (kind, grade, text) do update set used_at = now();
  end if;
  if new.attitude_text is not null
     and (tg_op = 'INSERT' or (old.attitude_grade, old.attitude_text) is distinct from (new.attitude_grade, new.attitude_text)) then
    insert into public.grade_phrases (kind, grade, text)
    values ('attitude', new.attitude_grade, new.attitude_text)
    on conflict (kind, grade, text) do update set used_at = now();
  end if;
  return null;
end;
$$;
revoke all on function private.remember_grade_phrases() from public, anon, authenticated, service_role;

create trigger homework_grades_remember_phrases
  after insert or update on public.homework_grades
  for each row execute function private.remember_grade_phrases();

-- ─── 5. 자동 포인트 규칙 ─────────────────────────────────────────────
-- 출석(present|makeup) + 과제 수행 등급 A 또는 B = 학생·수업마다 +1. 조건이 깨지면 그 행을 지운다.
-- (전에는 homework_checks.status = done이었다. 그 칸은 이제 화면에서 쓰지 않는다.)
create or replace function private.sync_session_points()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_student_id uuid;
  v_att public.attendance_status;
  v_grade public.grade_letter;
begin
  if tg_op = 'DELETE' then
    v_session_id := old.session_id;
    v_student_id := old.student_id;
  else
    v_session_id := new.session_id;
    v_student_id := new.student_id;
  end if;

  -- (수업, 학생) 단위로 계산을 줄 세운다(설명은 20261107000200_points.sql).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_session_id::text || ':' || v_student_id::text, 0));

  select a.status into v_att
    from public.attendance a
   where a.session_id = v_session_id and a.student_id = v_student_id;
  select g.homework_grade into v_grade
    from public.homework_grades g
   where g.session_id = v_session_id and g.student_id = v_student_id;

  if coalesce(v_att, 'none') in ('present', 'makeup') and v_grade in ('A', 'B') then
    insert into public.points (student_id, session_id, amount, reason)
    values (v_student_id, v_session_id, 1, '출석·숙제 완료')
    on conflict (session_id, student_id) where session_id is not null do nothing;
  else
    -- 수동 행은 session_id가 null이라 여기서 지워지지 않는다.
    delete from public.points
     where session_id = v_session_id and student_id = v_student_id;
  end if;
  return null;
end;
$$;
revoke all on function private.sync_session_points() from public, anon, authenticated, service_role;

drop trigger homework_checks_sync_points on public.homework_checks;
drop trigger homework_checks_sync_points_on_delete on public.homework_checks;
create trigger homework_grades_sync_points
  after insert or update of homework_grade on public.homework_grades
  for each row execute function private.sync_session_points();
create trigger homework_grades_sync_points_on_delete
  after delete on public.homework_grades
  for each row execute function private.sync_session_points();
-- 자동 포인트가 (수업, 학생)에 묶여 있어 행을 다른 수업·학생으로 옮기지 못하게 한다(출결과 같은 검사).
create trigger homework_grades_forbid_key_move
  before update of session_id, student_id on public.homework_grades
  for each row execute function private.block_key_move();

-- ─── 6. 학부모 화면 ──────────────────────────────────────────────────
-- 응답: name, today, academy_name, notices(가장 최근 수업 날의 안내문 재료), records(최근 28일 출결·과제 등급),
--       tests(최근 28일). 포인트·클리닉·이번 주 수업은 뺀다. 원장 메모(lesson_notes·테스트 메모)는 넣지 않는다.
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

  select c.value ->> 'academy_name' into v_academy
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
    'notices', v_notices,
    'records', v_records,
    'tests', v_tests);
end;
$$;
revoke all on function public.guardian_view(text) from public, anon, authenticated, service_role;
grant execute on function public.guardian_view(text) to anon, authenticated;
