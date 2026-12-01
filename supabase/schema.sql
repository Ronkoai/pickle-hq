-- ============================================================
-- 갠날이 오피스 · 합동 비서실 — Supabase 스키마
-- ------------------------------------------------------------
-- 사용법
--   1) https://supabase.com 에서 무료 프로젝트를 만듭니다.
--   2) 좌측 SQL Editor 에 이 파일 전체를 붙여 넣고 RUN.
--   3) Project Settings > API 에서 Project URL 과 anon public key 를 복사해
--      페이지의 ⚙️ 설정 > 실시간 DB 연결 에 입력합니다.
--
-- * anon key 는 공개 페이지에 들어가는 키입니다. 아래 정책은 "누구나 읽고 쓰기"
--   이므로 방 코드(room_code)는 구분용일 뿐 보안 경계가 아닙니다.
--   민감한 개인정보는 적지 마세요. (가족·지인용 내부 메모 수준 권장)
--
-- * 방 비밀번호(office_rooms.pin_hash)는 화면 잠금용입니다. 페이지가 먼저
--   게이트를 띄우고, 통과해야 그 방 데이터를 읽습니다. 다만 anon key 를 가진
--   사람이 API 를 직접 호출하는 것까지 막지는 못합니다(진짜 보안이 필요하면
--   Supabase Auth 로그인 + 사용자별 RLS 가 필요합니다).
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- 멤버 ----------
create table if not exists public.office_members (
  id            text primary key,
  room_code     text not null default 'gannali-office',
  name          text not null,
  role          text default '',
  emoji         text default '🐣',
  avatar        text default '',
  seat          text default 'desk',          -- command | boardroom | desk | lounge
  online        boolean not null default true,
  doing         text default '',
  is_placeholder boolean not null default false,
  sort          integer not null default 0,
  created_at    timestamptz not null default now()
);

-- ---------- 회의실 채팅 ----------
create table if not exists public.office_messages (
  id          text primary key,
  room_code   text not null default 'gannali-office',
  channel     text not null default 'boardroom',   -- boardroom | command | lounge
  author_id   text,
  author_name text,
  body        text not null,
  created_at  timestamptz not null default now()
);

-- ---------- 작업실 보드 ----------
create table if not exists public.office_tasks (
  id         text primary key,
  room_code  text not null default 'gannali-office',
  title      text not null,
  owner_id   text,
  status     text not null default 'todo',         -- todo | doing | done
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- 메모 ----------
create table if not exists public.office_memos (
  id          text primary key,
  room_code   text not null default 'gannali-office',
  body        text not null,
  color       text default 'butter',
  pinned      boolean not null default false,
  author_name text default '',
  created_at  timestamptz not null default now()
);

-- ---------- AI 한도 트래커 ----------
create table if not exists public.office_limits (
  id         text primary key,
  room_code  text not null default 'gannali-office',
  label      text not null default 'AI 사용량',
  member_id  text,
  used       integer not null default 0,
  total      integer not null default 100,
  reset_at   text default '',
  updated_at timestamptz not null default now()
);

-- ---------- 방(방 목록·잠금) ----------
--   pin_hash = SHA-256(방코드 + ":" + 비밀번호) 의 hex 64자리.
--   ⚠️ 이 파일은 공개 저장소에 올라갑니다. 비밀번호 평문은 절대 적지 마세요.
--      실제 해시 값은 페이지의 🔒 게이트에서 처음 정할 때, 또는 ⚙️ 설정 >
--      비밀번호 변경 으로만 이 테이블에 기록됩니다.
create table if not exists public.office_rooms (
  room_code  text primary key,
  name       text not null default '',
  is_locked  boolean not null default false,
  pin_hash   text,
  updated_at timestamptz not null default now()
);

-- ---------- 인덱스 ----------
create index if not exists office_members_room_idx  on public.office_members (room_code);
create index if not exists office_messages_room_idx on public.office_messages (room_code, channel, created_at);
create index if not exists office_tasks_room_idx    on public.office_tasks (room_code, status);
create index if not exists office_memos_room_idx    on public.office_memos (room_code);
create index if not exists office_limits_room_idx   on public.office_limits (room_code);

-- ---------- 방 목록 기본값 (비밀번호는 비워 둠 → 처음 열 때 게이트에서 설정) ----------
insert into public.office_rooms (room_code, name, is_locked, pin_hash) values
  ('gannali-office', '갠날이 오피스', false, null),
  ('gannali-family', '갠날이 오피스 · 가정', true, null),
  ('gannali-work',   '갠날이 오피스 · 업무', true, null)
on conflict (room_code) do nothing;

-- ---------- RLS: 공개 방 정책 ----------
alter table public.office_members  enable row level security;
alter table public.office_messages enable row level security;
alter table public.office_tasks    enable row level security;
alter table public.office_memos    enable row level security;
alter table public.office_limits   enable row level security;
alter table public.office_rooms    enable row level security;

drop policy if exists office_members_all  on public.office_members;
drop policy if exists office_messages_all on public.office_messages;
drop policy if exists office_tasks_all    on public.office_tasks;
drop policy if exists office_memos_all    on public.office_memos;
drop policy if exists office_limits_all   on public.office_limits;
drop policy if exists office_rooms_select on public.office_rooms;
drop policy if exists office_rooms_insert on public.office_rooms;
drop policy if exists office_rooms_update on public.office_rooms;

create policy office_members_all  on public.office_members  for all to anon, authenticated using (true) with check (true);
create policy office_messages_all on public.office_messages for all to anon, authenticated using (true) with check (true);
create policy office_tasks_all    on public.office_tasks    for all to anon, authenticated using (true) with check (true);
create policy office_memos_all    on public.office_memos    for all to anon, authenticated using (true) with check (true);
create policy office_limits_all   on public.office_limits   for all to anon, authenticated using (true) with check (true);

-- 방 잠금 정보는 누구나 읽되(게이트가 확인해야 함), 삭제는 막습니다.
create policy office_rooms_select on public.office_rooms for select to anon, authenticated using (true);
create policy office_rooms_insert on public.office_rooms for insert to anon, authenticated with check (true);
create policy office_rooms_update on public.office_rooms for update to anon, authenticated using (true) with check (true);

-- ---------- 테이블 권한 (RLS 정책만으로는 API 접근이 열리지 않음) ----------
grant select, insert, update, delete on public.office_members  to anon, authenticated;
grant select, insert, update, delete on public.office_messages to anon, authenticated;
grant select, insert, update, delete on public.office_tasks    to anon, authenticated;
grant select, insert, update, delete on public.office_memos    to anon, authenticated;
grant select, insert, update, delete on public.office_limits   to anon, authenticated;
grant select, insert, update, delete on public.office_rooms    to anon, authenticated;

-- ---------- Realtime ----------
-- 삭제(DELETE) 이벤트에도 이전 값이 실려 오도록
alter table public.office_members  replica identity full;
alter table public.office_messages replica identity full;
alter table public.office_tasks    replica identity full;
alter table public.office_memos    replica identity full;
alter table public.office_limits   replica identity full;
alter table public.office_rooms    replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['office_members', 'office_messages', 'office_tasks', 'office_memos', 'office_limits', 'office_rooms']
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


-- ============================================================
-- 업무용 방 · 멀티 에이전트 오케스트레이션 (나중에 추가된 섹션)
--   별도 파일 supabase/schema-workflows.sql 과 같은 내용입니다.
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
