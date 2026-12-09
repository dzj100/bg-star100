-- ============================================================
-- 狼人真言：加入 / 离开房间的原子操作（按 clientId 认领座位）
-- 在 Supabase Dashboard → SQL Editor 中整段执行一次。
--
-- 为什么需要它：
--   客户端原来的 netJoinRoom 是「SELECT seats → 本地追加 → UPDATE seats」，
--   两人同时加入仍可能互相覆盖（只能靠多次读回校验自愈）。
--   这里用行锁把同房间的加入/离开串行化；clientId 用于刷新/重连时认领原座位，
--   即使游戏已开始也能回到自己的位置。
-- ============================================================

create or replace function public.join_room_cid(
  p_room_id text,
  p_name text,
  p_client_id text,
  p_max_players integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.rooms%rowtype;
  v_seats jsonb;
  v_mine jsonb;
  v_max_players integer;
  v_count integer;
  v_free integer := -1;
  v_i integer;
  v_new_seat jsonb;
  v_sorted jsonb;
begin
  if p_room_id is null or btrim(p_room_id) = '' then
    raise exception '房间号无效';
  end if;
  if p_client_id is null or btrim(p_client_id) = '' then
    raise exception '缺少客户端标识';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception '昵称不能为空';
  end if;

  select * into v_room
    from public.rooms
   where id = p_room_id
     for update;

  if not found then
    raise exception '房间不存在';
  end if;

  -- state.closed 可能是布尔 true，也可能是原因字符串：存在且非布尔 false 即视为已解散
  if v_room.state is not null and jsonb_typeof(v_room.state) = 'object'
     and (v_room.state->'closed') is not null
     and v_room.state->'closed' <> 'false'::jsonb then
    raise exception '房间已解散';
  end if;

  v_seats := coalesce(v_room.seats::jsonb, '[]'::jsonb);
  if jsonb_typeof(v_seats) <> 'array' then
    v_seats := '[]'::jsonb;
  end if;

  -- 已有座位：刷新 / 重连 / 重复点加入，直接认领（游戏已开始也允许）
  select s into v_mine
    from jsonb_array_elements(v_seats) as s
   where jsonb_typeof(s) = 'object'
     and s->>'clientId' = p_client_id
   limit 1;

  if v_mine is not null then
    return jsonb_build_object(
      'seatIndex', coalesce(nullif(v_mine->>'seatIndex', '')::integer, 0),
      'room', to_jsonb(v_room),
      'rejoined', true
    );
  end if;

  if v_room.status = 'playing' then
    raise exception '游戏已开始';
  end if;
  if v_room.status = 'finished' then
    raise exception '房间已结束';
  end if;

  v_max_players := greatest(2, least(coalesce(p_max_players, 10), 100));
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
    'joinedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'seatIndex', v_free,
    'clientId', p_client_id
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
    'room', to_jsonb(v_room),
    'rejoined', false
  );
end;
$$;

-- 离开房间：按 clientId 精确移除，避免误删同座位号的后来者
create or replace function public.leave_room_cid(
  p_room_id text,
  p_client_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seats jsonb;
  v_next_seats jsonb;
begin
  if p_room_id is null or btrim(p_room_id) = '' or p_client_id is null or btrim(p_client_id) = '' then
    return jsonb_build_object('removed', false, 'seats', '[]'::jsonb);
  end if;

  select seats::jsonb
    into v_seats
    from public.rooms
   where id = p_room_id
     for update;

  if not found then
    return jsonb_build_object('removed', false, 'seats', '[]'::jsonb);
  end if;

  v_seats := coalesce(v_seats, '[]'::jsonb);
  if jsonb_typeof(v_seats) <> 'array' then
    v_seats := '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(s), '[]'::jsonb)
    into v_next_seats
    from jsonb_array_elements(v_seats) as s
   where coalesce(s->>'clientId', '') <> p_client_id;

  if v_next_seats = v_seats then
    return jsonb_build_object('removed', false, 'seats', v_seats);
  end if;

  update public.rooms
     set seats = v_next_seats
   where id = p_room_id;

  return jsonb_build_object('removed', true, 'seats', v_next_seats);
end;
$$;

revoke all on function public.join_room_cid(text, text, text, integer) from public;
revoke all on function public.leave_room_cid(text, text) from public;
grant execute on function public.join_room_cid(text, text, text, integer) to anon, authenticated;
grant execute on function public.leave_room_cid(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
