-- ============================================================
-- 갠날이 오피스 · 업무용 방 — 멀티 에이전트 오케스트레이션
-- ------------------------------------------------------------
-- 사용법: Supabase 대시보드 > SQL Editor 에 붙여 넣고 RUN.
--   * schema.sql 을 이미 적용한 프로젝트에 추가로 실행하는 파일입니다.
--   * 여러 번 실행해도 안전합니다 (if not exists / drop policy if exists).
--   * 방 코드는 구분용이며 보안 경계가 아닙니다. 비밀번호·개인정보·API 시크릿은
--     적지 마세요. (office_rooms.pin_hash 만 예외적으로 해시 저장)
-- ============================================================

-- ---------- 오케스트레이션 안건 ----------
create table if not exists public.office_workflows (
  id                text primary key,
  room_code         text not null default 'gannali-work',
  title             text not null,
  topic_type        text not null default 'sns_carousel',   -- sns_carousel | blog | shorts | etc
  stage             text not null default 'proposal',       -- proposal | discussion | plan_review | production | final_review | published
  status            text not null default 'active',         -- active | waiting_approval | revision_requested | completed
  brief             text default '',
  plan_doc          jsonb,
  deliverables      jsonb,
  commander_summary text default '',
  approved_plan_by  text default '',
  approved_final_by text default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------- 에이전트 토론·작업 로그 ----------
create table if not exists public.office_workflow_logs (
  id          text primary key,
  workflow_id text not null references public.office_workflows (id) on delete cascade,
  room_code   text not null default 'gannali-work',
  stage       text default '',
  zone        text not null default 'meeting',  -- lounge | meeting | studio | command
  agent_name  text default '',
  agent_role  text default '참여자',            -- 리서치 | 카피라이터 | 팩트체커 | 디자이너 | 지휘자 | 참여자
  message     text not null,
  artifact_url text default '',
  created_at  timestamptz not null default now()
);

-- ---------- 인덱스 ----------
create index if not exists office_workflows_room_idx      on public.office_workflows (room_code, updated_at desc);
create index if not exists office_workflow_logs_wf_idx    on public.office_workflow_logs (workflow_id, created_at);
create index if not exists office_workflow_logs_room_idx  on public.office_workflow_logs (room_code, created_at);

-- ---------- RLS · 권한 (기존 테이블과 같은 "누구나 읽고 쓰기" 정책) ----------
alter table public.office_workflows      enable row level security;
alter table public.office_workflow_logs  enable row level security;

drop policy if exists office_workflows_all     on public.office_workflows;
drop policy if exists office_workflow_logs_all on public.office_workflow_logs;

create policy office_workflows_all     on public.office_workflows     for all to anon, authenticated using (true) with check (true);
create policy office_workflow_logs_all on public.office_workflow_logs for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.office_workflows     to anon, authenticated;
grant select, insert, update, delete on public.office_workflow_logs to anon, authenticated;

-- ---------- Realtime ----------
alter table public.office_workflows     replica identity full;
alter table public.office_workflow_logs replica identity full;

do $$
declare t text;
begin
  foreach t in array array['office_workflows', 'office_workflow_logs']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then
        execute format('create publication supabase_realtime for table public.%I', t);
      when others then null;
    end;
  end loop;
end $$;
