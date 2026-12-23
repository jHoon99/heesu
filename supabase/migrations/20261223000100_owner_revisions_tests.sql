-- 원장 수정 요청 2단계: 테스트를 반 단위로 입력하고, 클리닉을 없앤다.
-- (docs/superpowers/specs/2026-12-23-owner-revisions.md §2.3, §2.4)

-- ─── 1. 클리닉 삭제 ──────────────────────────────────────────────────
drop trigger test_results_clinic on public.test_results;
drop trigger test_results_drop_open_clinic on public.test_results;
drop function private.clinic_from_test();
drop function private.clinic_drop_open_for_test();
drop view public.clinic_board;
drop table public.clinic_items;
drop function private.clinic_set_done_at();
drop type public.clinic_kind;
drop type public.clinic_status;

-- ─── 2. test_results: 100점 기준, 반 묶음 ────────────────────────────
alter type public.test_kind add value 'reading';
alter type public.test_kind add value 'mock';

-- 만점이 제각각이던 옛 점수는 100점 기준으로 바꾼다(18/20 → 90).
alter table public.test_results drop constraint test_results_check;
update public.test_results set score = round(score * 100.0 / max_score)::int where max_score <> 100;
alter table public.test_results drop column pass_score;
alter table public.test_results drop column max_score;
alter table public.test_results drop constraint test_results_score_check;
alter table public.test_results add constraint test_results_score_check check (score between 0 and 100);

-- 어느 반에서 본 테스트인지. 반을 지워도 학생 기록은 남는다.
alter table public.test_results add column class_id uuid references public.classes on delete set null;
-- 옛 기록: 학생이 반 하나에만 속해 있으면 그 반으로 묶는다.
update public.test_results r
   set class_id = m.class_id
  from (select student_id, min(class_id::text)::uuid as class_id
          from public.class_members group by student_id having count(*) = 1) m
 where m.student_id = r.student_id;
create index test_results_class_idx on public.test_results (class_id, taken_on desc);
-- 같은 반·날짜·종류·테스트명에 학생 한 줄.
create unique index test_results_batch_idx
  on public.test_results (class_id, taken_on, kind, title, student_id);

-- 원장이 반 전원을 한 번에 저장한다(id 기준 upsert). 수정은 날짜·종류·이름·점수·메모만.
grant insert (id, class_id) on public.test_results to authenticated;
grant update (id, student_id, class_id, taken_on, kind, title, score, memo) on public.test_results to authenticated;
create policy test_results_admin_update on public.test_results
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- upsert는 모든 컬럼을 다시 쓰므로 update 권한을 주되, 학생·반은 못 바꾸게 막는다.
-- 반을 지우면 FK가 class_id를 null로 비우는데, 그건 막지 않는다(기록은 학생에게 남는다).
create function private.test_results_keep_keys()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.student_id is distinct from old.student_id
     or (new.class_id is not null and new.class_id is distinct from old.class_id) then
    raise exception '테스트 기록은 다른 학생이나 반으로 옮길 수 없어요. 지우고 다시 입력해 주세요.';
  end if;
  return new;
end;
$$;
revoke all on function private.test_results_keep_keys() from public, anon, authenticated, service_role;
create trigger test_results_keep_keys
  before update of id, student_id, class_id on public.test_results
  for each row execute function private.test_results_keep_keys();
