-- 학생 허브 테스트: lesson_notes·test_results·counsel_notes(설계 13장 S1·S3·S12). 가짜 데이터만 쓴다.
-- 쓰기는 원장(admins + aal2)만. 학생은 자기 테스트만 읽고, 수업 메모·상담 기록은 못 본다.
begin;
set local client_min_messages = warning;
create extension if not exists pgtap with schema extensions;
select plan(61);

delete from public.sessions;
delete from public.class_members;
delete from public.classes;
delete from public.students;
delete from private.audit_log where table_name = 'public.counsel_notes';

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000a019', 'admin19@example.test'),
  ('00000000-0000-4000-8000-00000000c019', 'hub_a@student.heesu.internal'),
  ('00000000-0000-4000-8000-00000000d019', 'hub_b@student.heesu.internal'),
  ('00000000-0000-4000-8000-00000000e019', 'hub_l@student.heesu.internal'),
  ('00000000-0000-4000-8000-00000000b019', 'nobody19@example.test');
insert into private.admins (user_id) values ('00000000-0000-4000-8000-00000000a019');
insert into public.students (id, user_id, login_id, name, grade, status) values
  ('10000000-0000-4000-8000-00000000c019', '00000000-0000-4000-8000-00000000c019', 'hub_a', '가짜허브A', '고1', 'active'),
  ('10000000-0000-4000-8000-00000000d019', '00000000-0000-4000-8000-00000000d019', 'hub_b', '가짜허브B', '고1', 'active'),
  ('10000000-0000-4000-8000-00000000e019', '00000000-0000-4000-8000-00000000e019', 'hub_l', '가짜허브L', '고1', 'left');
-- 반 X(A·B·L), Y(아무도 없음)
insert into public.classes (id, name, level) values
  ('20000000-0000-4000-8000-00000000a019', '가짜 허브반 X', 'high'),
  ('20000000-0000-4000-8000-00000000b019', '가짜 허브반 Y', 'high');
insert into public.class_members (class_id, student_id) values
  ('20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019'),
  ('20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019'),
  ('20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000e019');
insert into public.sessions (id, class_id, date) values
  ('30000000-0000-4000-8000-00000000a019', '20000000-0000-4000-8000-00000000a019', '2026-11-05'),
  ('30000000-0000-4000-8000-00000000b019', '20000000-0000-4000-8000-00000000b019', '2026-11-05');

-- ─── 권한 ───────────────────────────────────────────────────────────
select table_privs_are('public', 'lesson_notes', 'anon', ARRAY[]::text[], 'anon: lesson_notes 권한 없음');
select table_privs_are('public', 'test_results', 'anon', ARRAY[]::text[], 'anon: test_results 권한 없음');
select table_privs_are('public', 'counsel_notes', 'anon', ARRAY[]::text[], 'anon: counsel_notes 권한 없음');
select table_privs_are('public', 'lesson_notes', 'service_role', ARRAY[]::text[], 'service_role: lesson_notes 권한 없음');
select table_privs_are('public', 'counsel_notes', 'service_role', ARRAY[]::text[], 'service_role: counsel_notes 권한 없음');
select table_privs_are('public', 'test_results', 'authenticated', ARRAY['DELETE', 'SELECT'],
  'authenticated: test_results는 select·delete + 컬럼 insert·update');
select column_privs_are('public', 'test_results', 'created_at', 'authenticated', ARRAY['SELECT'],
  'authenticated: test_results.created_at은 select만');
select hasnt_table('public', 'clinic_items', 'clinic_items 테이블은 없다');
select hasnt_view('public', 'clinic_board', 'clinic_board 뷰는 없다');
select table_privs_are('public', 'counsel_notes', 'authenticated', ARRAY['DELETE', 'SELECT'],
  'authenticated: counsel_notes는 select·delete + 컬럼 insert(수정 없음)');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a019","role":"authenticated","aal":"aal2"}';

select lives_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '(가짜) 단어 약함')$$,
  '원장: 메모 insert');
select lives_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '(가짜) 다시')
  on conflict (session_id, student_id) do update set note = excluded.note$$,
  '원장: upsert로 메모 고치기');
select throws_ok($$insert into public.lesson_notes (session_id, student_id, needs_word_retest)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', true)$$,
  '42703', null, 'needs_word_retest 컬럼은 없다');

select lives_ok($$delete from public.lesson_notes where student_id = '10000000-0000-4000-8000-00000000c019'$$,
  '원장: 메모 삭제');

-- 반 소속·형식 검사
select throws_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000b019', '10000000-0000-4000-8000-00000000c019', '(가짜)')$$,
  'P0001', '이 반 학생이 아니에요. 반 배정을 먼저 확인해 주세요.', '반에 없는 학생 메모는 거부');
select throws_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', repeat('가', 1001))$$,
  '23514', null, '메모 1001자 거부');
select throws_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', E'a\x07')$$,
  '23514', null, '메모 제어 문자 거부');
select lives_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', E'(가짜)\n두 줄')$$,
  '메모 줄바꿈은 허용');

-- 테스트·상담
select lives_ok($$insert into public.test_results (id, class_id, student_id, taken_on, kind, title, score, memo) values
  ('40000000-0000-4000-8000-00000000c019', '20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜) Day 1', 90, null),
  ('40000000-0000-4000-8000-00000000d019', '20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', '2026-11-05', 'word', '(가짜) Day 1', 70, '(가짜) 메모')$$,
  '원장: 반 전원 테스트를 한 번에 저장');
select lives_ok($$insert into public.test_results (id, class_id, student_id, taken_on, kind, title, score, memo) values
  ('40000000-0000-4000-8000-00000000c019', '20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '2026-11-06', 'mock', '(가짜) 모의', 100, null),
  ('40000000-0000-4000-8000-00000000d019', '20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000d019', '2026-11-06', 'mock', '(가짜) 모의', 0, null)
  on conflict (id) do update set taken_on = excluded.taken_on, kind = excluded.kind, title = excluded.title,
    score = excluded.score, memo = excluded.memo, student_id = excluded.student_id, class_id = excluded.class_id$$,
  '원장: 같은 id로 다시 저장하면 날짜·종류·이름·점수가 바뀐다');
select is((select array_agg(kind::text || ':' || score order by score) from public.test_results), ARRAY['mock:0', 'mock:100'],
  '다시 저장: 행은 그대로 2개, 값만 바뀐다');
select throws_ok($$insert into public.test_results (class_id, student_id, taken_on, kind, title, score)
  values ('20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '2026-11-06', 'mock', '(가짜) 모의', 50)$$, '23505', null, '같은 반·날짜·종류·이름에 학생 두 줄은 거부');
select throws_ok($$update public.test_results set student_id = '10000000-0000-4000-8000-00000000d019' where student_id = '10000000-0000-4000-8000-00000000c019'$$,
  'P0001', '테스트 기록은 다른 학생이나 반으로 옮길 수 없어요. 지우고 다시 입력해 주세요.', '학생 바꾸기 거부');
select throws_ok($$update public.test_results set class_id = '20000000-0000-4000-8000-00000000b019'$$,
  'P0001', '테스트 기록은 다른 학생이나 반으로 옮길 수 없어요. 지우고 다시 입력해 주세요.', '반 바꾸기 거부');
select lives_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'reading', '(가짜) 독해', 55)$$, '원장: 반 없는 독해 테스트');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜)', 101)$$, '23514', null, '101점 거부');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜)', -1)$$, '23514', null, '음수 점수 거부');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', ' ', 1)$$, '23514', null, '빈 제목 거부');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', E'a\nb', 1)$$, '23514', null, '제목 줄바꿈 거부');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score, max_score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜)', 1, 20)$$, '42703', null, 'max_score 컬럼은 없다');
select lives_ok($$insert into public.counsel_notes (student_id, counseled_on, method, party, body)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'phone', 'guardian', E'(가짜) 상담\n내용')$$, '원장: 상담 기록');
select throws_ok($$insert into public.counsel_notes (student_id, counseled_on, method, party, body)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'phone', 'guardian', '  ')$$, '23514', null, '빈 상담 내용 거부');
select throws_ok($$insert into public.counsel_notes (student_id, counseled_on, method, party, body)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'phone', 'guardian', repeat('가', 2001))$$,
  '23514', null, '상담 2001자 거부');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a019","role":"authenticated","aal":"aal2"}';
reset role;

-- ─── 학생 A ─────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000c019","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.lesson_notes), 0, '학생: 수업 메모 0행(원장만)');
select is((select count(*)::int from public.counsel_notes), 0, '학생: 상담 기록 0행(원장만)');
select is((select count(*)::int from public.test_results), 2, '학생 A: 자기 테스트 2행만');
select is((select count(*)::int from public.test_results where student_id <> '10000000-0000-4000-8000-00000000c019'), 0,
  '학생 A: 학생 B 테스트 0행');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜)', 20)$$, '42501', null, '학생: 테스트 insert는 RLS 에러');
select throws_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '(가짜)')$$, '42501', null,
  '학생: 수업 메모 insert는 RLS 에러');
select throws_ok($$insert into public.counsel_notes (student_id, counseled_on, method, party, body)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'phone', 'student', '(가짜)')$$, '42501', null,
  '학생: 상담 insert는 RLS 에러');
select lives_ok($$update public.test_results set score = 100$$, '학생: 테스트 update는 에러 없이 0행');
select lives_ok($$delete from public.test_results$$, '학생: 테스트 delete는 에러 없이 0행');
reset role;
select is((select count(*)::int || ':' || sum(score) from public.test_results), '3:155', '학생: 테스트 원본 그대로');

-- ─── 퇴원생·아무나·원장 aal1 ─────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000e019","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.test_results), 0, '퇴원생: 테스트 0행');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000b019","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.lesson_notes), 0, '아무나: 수업 메모 0행');
select is((select count(*)::int from public.test_results), 0, '아무나: 테스트 0행');
select is((select count(*)::int from public.counsel_notes), 0, '아무나: 상담 0행');
select throws_ok($$insert into public.test_results (student_id, taken_on, kind, title, score)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'word', '(가짜)', 1)$$, '42501', null, '아무나: 테스트 insert는 RLS 에러');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a019","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.lesson_notes), 0, '원장 aal1: 수업 메모 0행');
select is((select count(*)::int from public.counsel_notes), 0, '원장 aal1: 상담 0행');
select throws_ok($$insert into public.counsel_notes (student_id, counseled_on, method, party, body)
  values ('10000000-0000-4000-8000-00000000c019', '2026-11-05', 'phone', 'student', '(가짜)')$$, '42501', null,
  '원장 aal1: 상담 insert는 RLS 에러');
select throws_ok($$insert into public.lesson_notes (session_id, student_id, note)
  values ('30000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '(가짜)')$$, 'P0001', null,
  '원장 aal1: 수업 메모 insert 거부(반 명단이 안 보여 소속 트리거가 먼저 막는다)');
reset role;

-- anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select * from public.test_results$$, '42501', null, 'anon: test_results select는 권한 에러');
select throws_ok($$select * from public.counsel_notes$$, '42501', null, 'anon: counsel_notes select는 권한 에러');
select throws_ok($$select * from public.lesson_notes$$, '42501', null, 'anon: lesson_notes select는 권한 에러');
reset role;

-- ─── 원장 삭제 ──────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a019","role":"authenticated","aal":"aal2"}';
select lives_ok($$delete from public.counsel_notes$$, '원장: 상담 삭제');
select lives_ok($$delete from public.test_results where kind = 'mock'$$, '원장: 테스트 삭제');
select is((select count(*)::int from public.test_results), 1, '원장: 삭제 뒤 테스트 1행');
reset role;

-- 반을 지우면(서버 쪽 경로) 테스트 기록은 남고 반 연결만 비워진다. 옮기기 금지 트리거가 이걸 막으면 안 된다.
insert into public.test_results (class_id, student_id, taken_on, kind, title, score)
  values ('20000000-0000-4000-8000-00000000a019', '10000000-0000-4000-8000-00000000c019', '2026-11-07', 'word', '(가짜) 반 삭제', 10);
select lives_ok($$delete from public.classes where id = '20000000-0000-4000-8000-00000000a019'$$,
  '테스트가 있는 반도 지울 수 있다');
select is((select count(*)::int || ':' || count(class_id) from public.test_results), '2:0',
  '반 삭제: 테스트 기록은 남고 반 연결만 비워진다');

-- ─── 감사 ───────────────────────────────────────────────────────────
select is((select count(*)::int from private.audit_log
            where table_name = 'public.counsel_notes' and actor = '00000000-0000-4000-8000-00000000a019'
              and op in ('INSERT', 'DELETE')), 2, '감사: 상담 INSERT·DELETE가 actor = 원장으로 남는다');

select * from finish();
rollback;
