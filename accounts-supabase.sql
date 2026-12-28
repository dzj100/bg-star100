-- ============================================================
-- 桌游助手合集 · 平台通用账户与战绩 Supabase 初始化
-- 在 Supabase Dashboard → SQL Editor 中整段执行一次。
--
-- 当前试点：mini-jubensha（迷你剧本杀）
--  - platform_accounts：账户名（统一小写）+ bcrypt 密码哈希
--  - platform_sessions：登录会话（只存 token 的 SHA-256，90 天过期）
--  - platform_match_results：对局战绩（按 game + round_id + username 幂等）
--  - anon 只能执行下方 RPC，不能直接读写三张表
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.platform_accounts (
  username        text primary key,
  password_hash   text not null,
  failed_attempts integer not null default 0,
  last_failed_at  timestamptz,
  created_at      timestamptz not null default now(),
  last_login_at   timestamptz
);

create table if not exists public.platform_sessions (
  token_hash text primary key,
  username   text not null references public.platform_accounts(username) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists platform_sessions_user_idx
  on public.platform_sessions (username);

create table if not exists public.platform_match_results (
  game       text not null,
  round_id   text not null,
  username   text not null references public.platform_accounts(username) on delete cascade,
  result     text not null check (result in ('win', 'lose')),
  created_at timestamptz not null default now(),
  primary key (game, round_id, username)
);

create index if not exists platform_match_results_user_idx
  on public.platform_match_results (username, game);

alter table public.platform_accounts enable row level security;
alter table public.platform_sessions enable row level security;
alter table public.platform_match_results enable row level security;

revoke all on table public.platform_accounts from anon, authenticated;
revoke all on table public.platform_sessions from anon, authenticated;
revoke all on table public.platform_match_results from anon, authenticated;

-- ============================================================
-- 内部辅助：用 token 解析当前登录账户
-- ============================================================

create or replace function public._platform_token_user(p_token text)
returns text
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select s.username
    from public.platform_sessions s
   where s.token_hash = encode(digest(btrim(coalesce(p_token, '')), 'sha256'), 'hex')
     and s.expires_at > now()
   limit 1
$$;

revoke all on function public._platform_token_user(text) from public;

-- ============================================================
-- 登录 / 自动注册
-- 返回 { exists:false } 表示账户不存在，由前端确认后再带 auto_register=true 重试
-- ============================================================

create or replace function public.platform_login(
  p_username text,
  p_password text,
  p_auto_register boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_password text := coalesce(p_password, '');
  v_acc public.platform_accounts%rowtype;
  v_created boolean := false;
  v_token text;
begin
  if v_username !~ '^[a-z0-9_.+-]{6,20}$' then
    raise exception '账户名需为 6~20 位英文、数字或 . _ + - 符号';
  end if;
  if v_password !~ '^[!-~]{6,20}$' then
    raise exception '密码需为 6~20 位字母、数字或符号（不含空格）';
  end if;

  select * into v_acc
    from public.platform_accounts
   where username = v_username;
  v_created := not found;

  if v_created then
    if not coalesce(p_auto_register, false) then
      return jsonb_build_object('exists', false);
    end if;
    begin
      insert into public.platform_accounts (username, password_hash, last_login_at)
      values (v_username, crypt(v_password, gen_salt('bf', 10)), now());
    exception when unique_violation then
      raise exception '该账户刚被注册，请返回重新登录';
    end;
  else
    if v_acc.failed_attempts >= 10
       and v_acc.last_failed_at is not null
       and v_acc.last_failed_at > now() - interval '10 minutes' then
      raise exception '密码错误次数过多，请 10 分钟后再试';
    end if;

    if crypt(v_password, v_acc.password_hash) <> v_acc.password_hash then
      update public.platform_accounts
         set failed_attempts = case
               when last_failed_at is not null and last_failed_at > now() - interval '10 minutes'
               then failed_attempts + 1
               else 1
             end,
             last_failed_at = now()
       where username = v_username;
      raise exception '密码不正确';
    end if;

    update public.platform_accounts
       set failed_attempts = 0,
           last_failed_at = null,
           last_login_at = now()
     where username = v_username;
  end if;

  delete from public.platform_sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.platform_sessions (token_hash, username, expires_at)
  values (
    encode(digest(v_token, 'sha256'), 'hex'),
    v_username,
    now() + interval '90 days'
  );

  return jsonb_build_object(
    'exists', true,
    'created', v_created,
    'username', v_username,
    'token', v_token
  );
end;
$$;

revoke all on function public.platform_login(text, text, boolean) from public;
grant execute on function public.platform_login(text, text, boolean) to anon, authenticated;

-- ============================================================
-- 会话校验 / 退出
-- ============================================================

create or replace function public.platform_session(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user text;
begin
  v_user := public._platform_token_user(p_token);
  if v_user is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'username', v_user);
end;
$$;

revoke all on function public.platform_session(text) from public;
grant execute on function public.platform_session(text) to anon, authenticated;

create or replace function public.platform_logout(p_token text)
returns void
language sql
security definer
set search_path = public, extensions, pg_temp
as $$
  delete from public.platform_sessions
   where token_hash = encode(digest(btrim(coalesce(p_token, '')), 'sha256'), 'hex');
$$;

revoke all on function public.platform_logout(text) from public;
grant execute on function public.platform_logout(text) to anon, authenticated;

-- ============================================================
-- 批量查询公开战绩（只按名精确查，只返回用户名 / 场次 / 胜场）
-- ============================================================

create or replace function public.platform_profiles(
  p_game text,
  p_usernames text[]
)
returns table(username text, games integer, wins integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with target as (
    select distinct lower(btrim(x)) as username
      from unnest(coalesce(p_usernames, '{}'::text[])) as x
     where lower(btrim(x)) ~ '^[a-z0-9_.+-]{6,20}$'
     limit 50
  )
  select t.username,
         count(r.game)::integer as games,
         count(r.game) filter (where r.result = 'win')::integer as wins
    from target t
    join public.platform_accounts a on a.username = t.username
    left join public.platform_match_results r
      on r.username = t.username
     and r.game = left(coalesce(p_game, ''), 40)
   group by t.username
   order by t.username;
$$;

revoke all on function public.platform_profiles(text, text[]) from public;
grant execute on function public.platform_profiles(text, text[]) to anon, authenticated;

-- ============================================================
-- 上报对局结果（幂等：同一 game + round_id 同一账户只记一次）
-- ============================================================

create or replace function public.platform_record_result(
  p_token text,
  p_game text,
  p_round_id text,
  p_result text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user text;
  v_game text := left(btrim(coalesce(p_game, '')), 40);
  v_round text := left(btrim(coalesce(p_round_id, '')), 120);
  v_result text := lower(btrim(coalesce(p_result, '')));
  v_recorded boolean := false;
  v_games integer := 0;
  v_wins integer := 0;
begin
  v_user := public._platform_token_user(p_token);
  if v_user is null then
    raise exception '登录已失效，请重新登录';
  end if;
  if v_game !~ '^[a-z0-9-]{1,40}$' then
    raise exception '游戏标识无效';
  end if;
  if v_round = '' then
    raise exception '对局标识无效';
  end if;
  if v_result not in ('win', 'lose') then
    raise exception '结算结果无效';
  end if;

  insert into public.platform_match_results (game, round_id, username, result)
  values (v_game, v_round, v_user, v_result)
  on conflict (game, round_id, username) do nothing;
  v_recorded := found;

  select count(*)::integer,
         count(*) filter (where result = 'win')::integer
    into v_games, v_wins
    from public.platform_match_results
   where game = v_game
     and username = v_user;

  return jsonb_build_object(
    'ok', true,
    'recorded', v_recorded,
    'username', v_user,
    'stats', jsonb_build_object('games', v_games, 'wins', v_wins)
  );
end;
$$;

revoke all on function public.platform_record_result(text, text, text, text) from public;
grant execute on function public.platform_record_result(text, text, text, text) to anon, authenticated;

-- ============================================================
-- 带账户加入房间（与 join_room_free 同逻辑，额外校验 token 并写入 seat.user）
-- 原 join_room_free 保持不变，其他游戏不受影响
-- ============================================================

create or replace function public.join_room_free_user(
  p_room_id text,
  p_name text,
  p_max_players integer default 4,
  p_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms%rowtype;
  v_seats jsonb;
  v_max_players integer;
  v_count integer;
  v_free integer := -1;
  v_i integer;
  v_user text;
  v_new_seat jsonb;
  v_sorted jsonb;
begin
  if p_room_id is null or btrim(p_room_id) = '' then
    raise exception '房间号无效';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception '昵称不能为空';
  end if;

  v_user := public._platform_token_user(p_token);
  if v_user is null then
    raise exception '登录已失效，请重新登录';
  end if;

  select * into v_room
    from public.rooms
   where id = p_room_id
     for update;

  if not found then
    raise exception '房间不存在';
  end if;

  if v_room.state is not null and jsonb_typeof(v_room.state) = 'object'
     and (v_room.state->'closed') is not null
     and v_room.state->'closed' <> 'false'::jsonb then
    raise exception '房间已解散';
  end if;
  if v_room.status = 'playing' then
    raise exception '游戏已开始';
  end if;
  if v_room.status = 'finished' then
    raise exception '房间已解散';
  end if;

  v_seats := coalesce(v_room.seats::jsonb, '[]'::jsonb);
  if jsonb_typeof(v_seats) <> 'array' then
    v_seats := '[]'::jsonb;
  end if;

  if exists (
    select 1
      from jsonb_array_elements(v_seats) as s
     where jsonb_typeof(s) = 'object'
       and lower(coalesce(s->>'user', '')) = v_user
  ) then
    raise exception '该账户已在房间中';
  end if;

  v_max_players := greatest(2, least(coalesce(p_max_players, 4), 100));
  v_count := jsonb_array_length(v_seats);
  if v_count >= v_max_players then
    raise exception '房间已满';
  end if;

  for v_i in 0 .. (v_max_players - 1) loop
    if not exists (
      select 1
        from jsonb_array_elements(v_seats) as s
       where jsonb_typeof(s) = 'object'
         and nullif(s->>'seatIndex', '')::integer = v_i
    ) then
      v_free := v_i;
      exit;
    end if;
  end loop;

  if v_free < 0 then
    select coalesce(max(nullif(s->>'seatIndex', '')::integer), -1) + 1
      into v_free
      from jsonb_array_elements(v_seats) as s
     where jsonb_typeof(s) = 'object';
  end if;

  v_new_seat := jsonb_build_object(
    'name', p_name,
    'user', v_user,
    'joinedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'seatIndex', v_free
  );

  select coalesce(
           jsonb_agg(s order by coalesce(nullif(s->>'seatIndex', '')::integer, 0)),
           '[]'::jsonb
         )
    into v_sorted
    from jsonb_array_elements(v_seats || jsonb_build_array(v_new_seat)) as s;

  update public.rooms
     set seats = v_sorted
   where id = p_room_id
   returning * into v_room;

  return jsonb_build_object(
    'seatIndex', v_free,
    'room', to_jsonb(v_room)
  );
end;
$$;

revoke all on function public.join_room_free_user(text, text, integer, text) from public;
grant execute on function public.join_room_free_user(text, text, integer, text) to anon, authenticated;

notify pgrst, 'reload schema';
