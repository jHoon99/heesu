-- homework_grades·grade_phrases 테스트(원장 수정 요청 §2.1·2.5). 가짜 데이터만 쓴다.
-- 쓰기는 원장(admins + aal2)만. 학생·퇴원생·아무나·원장 aal1은 0행, anon은 권한 에러.
-- 등급 설명을 저장하면 트리거가 문구 목록에 넣고, 같은 문구는 한 행으로 used_at만 새로 찍는다.
begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(45);

delete from public.grade_phrases;
delete from public.sessions;
delete from public.class_members;
delete from public.classes;
delete from public.students;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000a021', 'admin21@example.test'),
  ('00000000-0000-4000-8000-00000000c021', 'rev_a@student.heesu.internal'),
  ('00000000-0000-4000-8000-00000000d021', 'rev_b@student.heesu.internal'),
  ('00000000-0000-4000-8000-00000000b021', 'nobody21@example.test');
insert into private.admins (user_id) values ('00000000-0000-4000-8000-00000000a021');
insert into public.students (id, user_id, login_id, name, grade, status) values
  ('10000000-0000-4000-8000-00000000c021', '00000000-0000-4000-8000-00000000c021', 'rev_a', '가짜등급A', '중2', 'active'),
  ('10000000-0000-4000-8000-00000000d021', '00000000-0000-4000-8000-00000000d021', 'rev_b', '가짜등급B', '중2', 'active');
-- 반 X(A), Y(B)
insert into public.classes (id, name, level) values
  ('20000000-0000-4000-8000-00000000a021', '가짜 등급반 X', 'middle'),
  ('20000000-0000-4000-8000-00000000b021', '가짜 등급반 Y', 'middle');
insert into public.class_members (class_id, student_id) values
  ('20000000-0000-4000-8000-00000000a021', '10000000-0000-4000-8000-00000000c021'),
  ('20000000-0000-4000-8000-00000000b021', '10000000-0000-4000-8000-00000000d021');
insert into public.sessions (id, class_id, date) values
  ('30000000-0000-4000-8000-00000000a021', '20000000-0000-4000-8000-00000000a021', '2026-12-21'),
  ('30000000-0000-4000-8000-00000000b021', '20000000-0000-4000-8000-00000000a021', '2026-12-23');

-- ─── 권한 ───────────────────────────────────────────────────────────
select table_privs_are('public', 'homework_grades', 'anon', ARRAY[]::text[], 'anon: homework_grades 권한 없음');
select table_privs_are('public', 'grade_phrases', 'anon', ARRAY[]::text[], 'anon: grade_phrases 권한 없음');
select table_privs_are('public', 'homework_grades', 'service_role', ARRAY[]::text[], 'service_role: homework_grades 권한 없음');
select table_privs_are('public', 'grade_phrases', 'service_role', ARRAY[]::text[], 'service_role: grade_phrases 권한 없음');
select table_privs_are('public', 'homework_grades', 'authenticated', ARRAY['SELECT'],
  'authenticated: homework_grades 테이블 권한은 SELECT뿐 (DELETE 없음, 쓰기는 컬럼 단위)');
select table_privs_are('public', 'grade_phrases', 'authenticated', ARRAY['DELETE', 'SELECT'],
  'authenticated: grade_phrases는 select·delete (insert·update는 컬럼 단위)');
select column_privs_are('public', 'grade_phrases', 'text', 'authenticated', ARRAY['INSERT', 'SELECT'],
  'authenticated: grade_phrases.text는 고칠 수 없다');

-- ─── 원장 aal2 ──────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a021","role":"authenticated","aal":"aal2"}';

select lives_ok($$insert into public.homework_grades (session_id, student_id, word, word_attempt, grammar, reading, exam,
    homework_grade, homework_text, attitude_grade, attitude_text)
  values ('30000000-0000-4000-8000-00000000a021', '10000000-0000-4000-8000-00000000c021', 'pass', 1, 'o', 'tri', 'x',
    'B', '(가짜) 어순체화 암기', 'A', '(가짜) 집중 좋았습니다.')$$, '원장: 등급 행 insert');
select results_eq($$select kind::text, grade::text, text from public.grade_phrases order by kind$$,
  $$values ('attitude', 'A', '(가짜) 집중 좋았습니다.'), ('homework', 'B', '(가짜) 어순체화 암기')$$,
  '트리거: 과제·태도 설명이 문구 목록에 들어간다');

-- upsert 모양(PostgREST는 payload 컬럼을 모두 do update set에 넣는다). 글이 그대로면 used_at도 그대로.
reset role;
update public.grade_phrases set used_at = '2026-01-01 00:00+09';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a021","role":"authenticated","aal":"aal2"}';
select lives_ok($$insert into public.homework_grades (session_id, student_id, word, word_attempt, grammar, reading, exam,
    homework_grade, homework_text, attitude_grade, attitude_text)
  values ('30000000-0000-4000-8000-00000000a021', '10000000-0000-4000-8000-00000000c021', 'fail', null, 'o', 'o', null,
    'B', '(가짜) 어순체화 암기', 'A', '(가짜) 집중 좋았습니다.')
  on conflict (session_id, student_id) do update set session_id = excluded.session_id, student_id = excluded.student_id,
    word = excluded.word, word_attempt = excluded.word_attempt, grammar = excluded.grammar, reading = excluded.reading,
    exam = excluded.exam, homework_grade = excluded.homework_grade, homework_text = excluded.homework_text,
    attitude_grade = excluded.attitude_grade, attitude_text = excluded.attitude_text$$, '원장: 같은 키 upsert 통과');
select is((select word::text from public.homework_grades), 'fail', 'upsert: 단어 결과가 바뀐다');
select is((select count(*)::int from public.grade_phrases where used_at > '2026-06-01'), 0,
  '트리거: 설명이 그대로면 used_at을 건드리지 않는다');

-- 다른 수업에서 같은 문구를 다시 쓰면 한 행 그대로 used_at만 새로.
select lives_ok($$insert into public.homework_grades (session_id, student_id, homework_grade, homework_text)
  values ('30000000-0000-4000-8000-00000000b021', '10000000-0000-4000-8000-00000000c021', 'B', '(가짜) 어순체화 암기')$$,
  '원장: 다른 수업에 같은 문구');
select is((select count(*)::int from public.grade_phrases), 2, '트리거: 같은 문구는 한 번만 저장(2행 그대로)');
select is((select count(*)::int from public.grade_phrases where kind = 'homework' and used_at > '2026-06-01'), 1,
  '트리거: 다시 쓴 문구는 used_at이 새로 찍힌다');
-- 같은 글이라도 등급이 다르면 다른 문구.
select lives_ok($$update public.homework_grades set homework_grade = 'C'
  where session_id = '30000000-0000-4000-8000-00000000b021'$$, '원장: 등급만 바꿈');
select is((select count(*)::int from public.grade_phrases where kind = 'homework'), 2, '트리거: 등급이 다르면 따로 저장');

-- 형식 검사
select throws_ok($$update public.homework_grades set word = 'pass', word_attempt = null$$, '23514', null, '통과인데 차수 없음 거부');
select throws_ok($$update public.homework_grades set word = 'fail', word_attempt = 2$$, '23514', null, '미통과에 차수 거부');
select throws_ok($$update public.homework_grades set word = 'pass', word_attempt = 6$$, '23514', null, '차수 6 거부');
select throws_ok($$update public.homework_grades set homework_grade = null
  where session_id = '30000000-0000-4000-8000-00000000b021'$$, '23514', null, '등급 없이 설명만 남기기 거부');
select throws_ok($$update public.homework_grades set attitude_grade = 'A', attitude_text = repeat('가', 81)
  where session_id = '30000000-0000-4000-8000-00000000b021'$$, '23514', null, '설명 81자 거부');
select throws_ok($$update public.homework_grades set attitude_grade = 'A', attitude_text = E'a\nb'
  where session_id = '30000000-0000-4000-8000-00000000b021'$$, '23514', null, '설명 줄바꿈 거부');
select throws_ok($$insert into public.homework_grades (session_id, student_id, grammar)
  values ('30000000-0000-4000-8000-00000000a021', '10000000-0000-4000-8000-00000000d021', 'o')$$,
  'P0001', '이 반 학생이 아니에요. 반 배정을 먼저 확인해 주세요.', '반에 없는 학생 등급은 거부');
select throws_ok($$update public.homework_grades set session_id = '30000000-0000-4000-8000-00000000b021'
  where session_id = '30000000-0000-4000-8000-00000000a021'$$,
  'P0001', '출결·숙제 기록은 다른 수업이나 학생으로 옮길 수 없어요.', '등급 행을 다른 수업으로 옮기기 거부');
select throws_ok($$delete from public.homework_grades$$, '42501', null, '원장: 등급 행 delete는 권한 에러(칸을 비워 저장)');
select throws_ok($$update public.grade_phrases set text = '(가짜) 바꿈'$$, '42501', null, '원장: 문구 글 고치기는 권한 에러');

-- 문구 삭제(목록 옆 ×)
select lives_ok($$delete from public.grade_phrases where kind = 'attitude'$$, '원장: 문구 삭제');
select is((select count(*)::int from public.grade_phrases), 2, '원장: 삭제 뒤 2행');
reset role;

-- ─── 학생 A ─────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000c021","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.homework_grades), 0, '학생: 자기 등급도 0행(원장만)');
select is((select count(*)::int from public.grade_phrases), 0, '학생: 문구 0행');
select throws_ok($$insert into public.homework_grades (session_id, student_id, grammar)
  values ('30000000-0000-4000-8000-00000000b021', '10000000-0000-4000-8000-00000000c021', 'o')
  on conflict (session_id, student_id) do update set grammar = excluded.grammar$$, '42501', null, '학생: 등급 쓰기는 RLS 에러');
select throws_ok($$insert into public.grade_phrases (kind, grade, text) values ('homework', 'A', '(가짜)')$$, '42501', null,
  '학생: 문구 insert는 RLS 에러');
select lives_ok($$update public.homework_grades set grammar = 'x'$$, '학생: 등급 update는 에러 없이 0행');
select lives_ok($$delete from public.grade_phrases$$, '학생: 문구 delete는 에러 없이 0행');
reset role;
select is((select count(*)::int from public.grade_phrases), 2, '학생: 문구 원본 그대로');
select is((select count(*)::int from public.homework_grades where grammar = 'x'), 0, '학생: 등급 원본 그대로');

-- ─── 아무나·원장 aal1·anon ───────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000b021","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.homework_grades), 0, '아무나: 등급 0행');
select is((select count(*)::int from public.grade_phrases), 0, '아무나: 문구 0행');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a021","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.homework_grades), 0, '원장 aal1: 등급 0행');
select is((select count(*)::int from public.grade_phrases), 0, '원장 aal1: 문구 0행');
select throws_ok($$insert into public.grade_phrases (kind, grade, text) values ('homework', 'A', '(가짜)')$$, '42501', null,
  '원장 aal1: 문구 insert는 RLS 에러');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select * from public.homework_grades$$, '42501', null, 'anon: homework_grades select는 권한 에러');
select throws_ok($$select * from public.grade_phrases$$, '42501', null, 'anon: grade_phrases select는 권한 에러');
reset role;

-- ─── 트리거 함수는 직접 부를 수 없다 ─────────────────────────────────
select is(has_function_privilege('authenticated', 'private.remember_grade_phrases()', 'execute'), false,
  'authenticated: private.remember_grade_phrases 실행 권한 없음');

select * from finish();
rollback;
