-- ============================================================
-- 同词相遇 / 时序谜局：加入房间的原子操作（最小空位分配）
-- 在 Supabase Dashboard → SQL Editor 中整段执行一次（两个游戏共用）。
--
-- 为什么需要它：
--   客户端原来的 netJoinRoom 是「SELECT seats → 本地追加 → UPDATE seats」，
--   两人同时加入会读到同一份旧数据、抢到同一个座位号，后写覆盖先写。
--   这两个游戏的引擎按 names 数组下标（0..n-1）标识玩家，座位号必须紧凑，
--   所以不能复用 join_room 的 max(seatIndex)+1（离席后会留下空洞），
--   这里在行锁内按「最小空位」分配，并顺带处理双人房满员 / 已解散等状态。
--
-- leave_room 复用 bomb-busters/room-rpc.sql 里已部署的那份。
-- 若本函数尚未部署，客户端会自动回退到旧的加入/离开逻辑。
-- ============================================================

create or replace function public.join_room_free(
  p_room_id text,
  p_name text,
  p_max_players integer default 4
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
  v_new_seat jsonb;
  v_sorted jsonb;
begin
  if p_room_id is null or btrim(p_room_id) = '' then
    raise exception '房间号无效';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception '昵称不能为空';
  end if;

  -- 同房间的加入在这里排队，读到的一定是上一笔提交后的最新 seats
  select * into v_room
    from public.rooms
   where id = p_room_id
     for update;

  if not found then
    raise exception '房间不存在';
  end if;

  -- state.closed 可能是布尔 true，也可能是 'host-left' 这类原因字符串：
  -- 只要存在且不是布尔 false 就视为已解散（不能用 ::boolean，字符串会转换失败）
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

  v_max_players := greatest(2, least(coalesce(p_max_players, 4), 100));
  v_count := jsonb_array_length(v_seats);
  if v_count >= v_max_players then
    raise exception '房间已满';
  end if;

  if v_room.state is not null and jsonb_typeof(v_room.state) = 'object'
     and (v_room.state #>> '{pending,mode}') = 'duel'
     and v_count >= 2 then
    raise exception '双人房间已满';
  end if;

  -- 最小空位：离席留下的洞优先补上，保证座位号紧凑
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
    -- 历史数据可能已有越界座位号：退化为 max+1，保证不撞号
    select coalesce(max(nullif(s->>'seatIndex', '')::integer), -1) + 1
      into v_free
      from jsonb_array_elements(v_seats) as s
     where jsonb_typeof(s) = 'object';
  end if;

  v_new_seat := jsonb_build_object(
    'name', p_name,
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

revoke all on function public.join_room_free(text, text, integer) from public;
grant execute on function public.join_room_free(text, text, integer) to anon, authenticated;

-- 让 PostgREST 立即刷新 schema cache
notify pgrst, 'reload schema';
