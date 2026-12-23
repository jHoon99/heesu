-- 가짜 데이터만 넣어요. 실제 이름·연락처·이메일·운영 데이터 덤프는 절대 넣지 않아요 (공개 저장소, 설계 13장 S14).

-- 랜딩 문구: 로컬 확인용 명백한 가짜 값이에요. 모든 값에 (예시)를 붙여요.
insert into public.site_content (key, value) values
  ('notice', '{"title": "(예시) 공지 제목", "body": "(예시) 공지 내용이에요.", "visible": false}'),
  ('classes', '[
     {"name": "(예시) 중등 기초반", "grades": "(예시) 중1·중2", "schedule": "(예시) 월·수 17:00–19:00", "capacity": 8},
     {"name": "(예시) 고등 독해반", "grades": "(예시) 고1·고2", "schedule": "(예시) 화·목 19:00–21:00", "capacity": null}
   ]'),
  ('tuition', '{"middle": "(예시) 월 00만 원", "high": "(예시) 월 00만 원", "note": "(예시) 수강료 안내 문구예요."}'),
  ('contact', '{"phone": "063-000-0000", "address": "전북 전주시 (예시 주소)"}'),
  ('legal', '{"academy_name": "(예시) 희수영어", "registration_no": "(예시) 제0000-00호", "subjects": "(예시) 영어", "tuition_notice": "(예시) 교습비 게시 문구예요."}'),
  ('points_goal', '30');

-- ─── 로컬 로그인 계정 (가짜, 로컬 전용) ───────────────────────────────
-- 아래 비밀번호는 로컬 확인용으로 공개된 값이에요. 클라우드에는 시드를 넣지 않아요(계획 7).
--   원장 admin@example.test / local-admin-pass-1234 (첫 로그인 때 TOTP를 등록해요)
--   학생 haneul / student-pass-1, minjun / student-pass-1 (로그인하면 새 비밀번호를 정해요)
-- 토큰 컬럼이 NULL이면 GoTrue 로그인이 깨져서 ''로 넣어요.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt(u.pw, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(),
  '', '', '', ''
from (values
  ('00000000-0000-4000-8000-5ee0000000a1'::uuid, 'admin@example.test', 'local-admin-pass-1234'),
  ('00000000-0000-4000-8000-5ee0000000c1'::uuid, 'haneul@student.heesu.internal', 'student-pass-1'),
  ('00000000-0000-4000-8000-5ee0000000d1'::uuid, 'minjun@student.heesu.internal', 'student-pass-1')
) as u(id, email, pw);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.id in ('00000000-0000-4000-8000-5ee0000000a1', '00000000-0000-4000-8000-5ee0000000c1',
               '00000000-0000-4000-8000-5ee0000000d1');

insert into private.admins (user_id) values ('00000000-0000-4000-8000-5ee0000000a1');

-- ─── 학생·반 (가짜) ──────────────────────────────────────────────────
insert into public.students (id, user_id, login_id, name, grade, must_change_password) values
  ('10000000-0000-4000-8000-5ee0000000c1', '00000000-0000-4000-8000-5ee0000000c1', 'haneul', '김하늘', '중2', true),
  ('10000000-0000-4000-8000-5ee0000000d1', '00000000-0000-4000-8000-5ee0000000d1', 'minjun', '이민준', '고1', true),
  -- 로그인 계정이 없는 학생(출결 표를 채우는 용도)
  ('10000000-0000-4000-8000-5ee0000000e1', null, 'seoyeon', '박서연', '중2', true),
  ('10000000-0000-4000-8000-5ee0000000f1', null, 'doyun', '정도윤', '고1', true);

insert into public.student_private (student_id, school, guardian_name, guardian_phone, memo) values
  ('10000000-0000-4000-8000-5ee0000000c1', '(예시) 가짜중학교', '(예시) 보호자', '010-0000-0000', '(예시) 메모예요.');

-- day는 ISO 요일(1=월 … 7=일).
insert into public.classes (id, name, level, schedule, capacity) values
  ('20000000-0000-4000-8000-5ee0000000a1', '중등 기초반', 'middle',
   '[{"day":1,"start":"17:00","end":"19:00"},{"day":3,"start":"17:00","end":"19:00"}]', 8),
  ('20000000-0000-4000-8000-5ee0000000b1', '고등 독해반', 'high',
   '[{"day":2,"start":"19:00","end":"21:00"},{"day":4,"start":"19:00","end":"21:00"}]', null);

insert into public.class_members (class_id, student_id) values
  ('20000000-0000-4000-8000-5ee0000000a1', '10000000-0000-4000-8000-5ee0000000c1'),
  ('20000000-0000-4000-8000-5ee0000000a1', '10000000-0000-4000-8000-5ee0000000e1'),
  ('20000000-0000-4000-8000-5ee0000000b1', '10000000-0000-4000-8000-5ee0000000d1'),
  ('20000000-0000-4000-8000-5ee0000000b1', '10000000-0000-4000-8000-5ee0000000f1');

-- ─── 지난 3주 수업·출결·숙제 (가짜) ──────────────────────────────────
-- 어제까지 시간표 요일마다 수업 하나. 오늘 수업은 넣지 않아요(오늘 화면에서 "수업 시작"을 눌러 볼 수 있게).
insert into public.sessions (class_id, date, book_word, book_grammar, book_reading,
                             content_word, content_grammar, content_reading,
                             homework_word, homework_grammar, homework_reading, parent_comment)
select c.id, d::date, '(예시) 단어장', '(예시) 문법 교재', '(예시) 독해 교재',
       '(예시) day 1-3', '(예시) 수업 내용이에요.', null,
       '(예시) 단어 20개 외우기', '(예시) ~p.38까지 풀고 채점', null,
       '(예시) 이번 주도 잘 따라왔어요.'
  from public.classes c
 cross join generate_series(current_date - 21, current_date - 1, interval '1 day') d
 where extract(isodow from d)::int in (select (e->>'day')::int from jsonb_array_elements(c.schedule) e);

-- 학생·수업 순번(k = 반 안의 학생 순서, n = 그 학생의 수업 순서)으로 정해지는 패턴:
-- 출석이 대부분, 지각·결석·보강은 학생마다 하나씩. 숙제는 완료·미완료·미입력이 섞여요.
-- 출결·과제 등급을 넣으면 트리거가 자동 포인트(출석 + 과제 수행 A·B)를 만들어요.
create temporary table seed_marks as
select s.id as session_id, m.student_id,
       row_number() over (partition by m.student_id order by s.date) as n,
       dense_rank() over (partition by s.class_id order by m.student_id) as k
  from public.sessions s
  join public.class_members m on m.class_id = s.class_id;

insert into public.attendance (session_id, student_id, status)
select session_id, student_id,
       (case (n + k) % 6 when 0 then 'late' when 2 then 'absent' when 4 then 'makeup' else 'present' end)::public.attendance_status
  from seed_marks;

insert into public.homework_grades (session_id, student_id, word, word_attempt, grammar, reading,
                                    homework_grade, homework_text, attitude_grade, attitude_text)
select session_id, student_id,
       (case (n + k) % 4 when 0 then 'fail' else 'pass' end)::public.word_result,
       case (n + k) % 4 when 0 then null when 3 then 2 else 1 end,
       (case (n + 2 * k) % 5 when 0 then 'x' when 3 then 'tri' else 'o' end)::public.homework_mark,
       (case (n + k) % 3 when 0 then 'tri' else 'o' end)::public.homework_mark,
       (case (n + 2 * k) % 5 when 0 then 'C' when 3 then 'B' else 'A' end)::public.grade_letter,
       case (n + 2 * k) % 5 when 0 then '(예시) 절반만 해 왔어요.' when 3 then '(예시) 어순체화 암기' else '(예시) 꼼꼼히 해 왔어요.' end,
       'A'::public.grade_letter, '(예시) 집중/학습태도 좋았습니다.'
  from seed_marks;

drop table seed_marks;

-- 수동 가감 하나
insert into public.points (student_id, amount, reason) values
  ('10000000-0000-4000-8000-5ee0000000c1', 2, '(예시) 발표 참여');

-- ─── 질문·답변 (가짜) ────────────────────────────────────────────────
-- 학생 질문은 원래 학생 로그인으로만 들어간다(트리거가 student_id를 정한다). 시드는 postgres로 넣으므로 이 구간만 트리거를 끈다.
-- 김하늘: 답변 하나(트리거가 answered_at을 채운다). 이민준: 그 반 최근 수업에 연결, 미답변.
alter table public.questions disable trigger questions_prepare;
insert into public.questions (id, student_id, body) values
  ('60000000-0000-4000-8000-5ee0000000c1', '10000000-0000-4000-8000-5ee0000000c1',
   '(예시) 현재완료랑 과거형 차이를 잘 모르겠어요.');
insert into public.questions (student_id, session_id, body)
select '10000000-0000-4000-8000-5ee0000000d1', s.id, '(예시) 숙제 3번 해석이 맞는지 궁금해요.'
  from public.sessions s
 where s.class_id = '20000000-0000-4000-8000-5ee0000000b1'
 order by s.date desc
 limit 1;
alter table public.questions enable trigger questions_prepare;

insert into public.answers (question_id, body) values
  ('60000000-0000-4000-8000-5ee0000000c1', '(예시) 다음 수업 때 예문으로 같이 볼게요.');

-- ─── 상담 신청 (가짜) ─────────────────────────────────────────────────
-- 두 번째 행은 7개월 전이라 private.purge_stale_consultations()를 불러 삭제를 눈으로 확인할 수 있어요.
insert into public.consultations (parent_name, phone, grade, message, status, consent_version, consented_at, created_at) values
  ('(가짜) 박보호', '010-0000-0091', '중2', '(예시) 주말반이 있나요?', 'new', '2026-11-05', now() - interval '1 day', now() - interval '1 day'),
  ('(가짜) 최보호', '010-0000-0092', '고1', null, 'contacted', '2026-11-05', now() - interval '7 months', now() - interval '7 months');

-- ─── 수납 기록 (가짜) ─────────────────────────────────────────────────
-- 서울 기준 지난달(납부 완료)과 이번 달(미납). 수기 기록이라 실제 결제와 무관해요.
insert into public.payments (student_id, month, amount, paid_at, memo) values
  ('10000000-0000-4000-8000-5ee0000000c1',
   to_char((now() at time zone 'Asia/Seoul') - interval '1 month', 'YYYY-MM'), 250000,
   (date_trunc('month', (now() at time zone 'Asia/Seoul') - interval '1 month') + interval '4 days')::date, '(예시) 카드'),
  ('10000000-0000-4000-8000-5ee0000000c1',
   to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM'), 250000, null, '(예시) 카드');
