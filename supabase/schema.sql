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

-- ---------- 인덱스 ----------
create index if not exists office_members_room_idx  on public.office_members (room_code);
create index if not exists office_messages_room_idx on public.office_messages (room_code, channel, created_at);
create index if not exists office_tasks_room_idx    on public.office_tasks (room_code, status);
create index if not exists office_memos_room_idx    on public.office_memos (room_code);
create index if not exists office_limits_room_idx   on public.office_limits (room_code);

-- ---------- RLS: 공개 방 정책 ----------
alter table public.office_members  enable row level security;
alter table public.office_messages enable row level security;
alter table public.office_tasks    enable row level security;
alter table public.office_memos    enable row level security;
alter table public.office_limits   enable row level security;

drop policy if exists office_members_all  on public.office_members;
drop policy if exists office_messages_all on public.office_messages;
drop policy if exists office_tasks_all    on public.office_tasks;
drop policy if exists office_memos_all    on public.office_memos;
drop policy if exists office_limits_all   on public.office_limits;

create policy office_members_all  on public.office_members  for all to anon, authenticated using (true) with check (true);
create policy office_messages_all on public.office_messages for all to anon, authenticated using (true) with check (true);
create policy office_tasks_all    on public.office_tasks    for all to anon, authenticated using (true) with check (true);
create policy office_memos_all    on public.office_memos    for all to anon, authenticated using (true) with check (true);
create policy office_limits_all   on public.office_limits   for all to anon, authenticated using (true) with check (true);

-- ---------- Realtime ----------
-- 삭제(DELETE) 이벤트에도 이전 값이 실려 오도록
alter table public.office_members  replica identity full;
alter table public.office_messages replica identity full;
alter table public.office_tasks    replica identity full;
alter table public.office_memos    replica identity full;
alter table public.office_limits   replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['office_members', 'office_messages', 'office_tasks', 'office_memos', 'office_limits']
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
