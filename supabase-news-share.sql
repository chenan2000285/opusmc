-- ===========================================================================
-- OpusMC：公告 / 新闻板 + 股东名单（在 Supabase 的 SQL Editor 里整段粘贴，点 Run 一次）
-- 数据库：https://hspmhmtnhirygxgynffjgq.supabase.co（按你自己的项目改，别贴错项目）
-- ===========================================================================

-- ---------- 1. 作者名单（只有这里的人能写、改、删公告） ----------
create table if not exists public.mc_admins (username text primary key, at timestamptz not null default now());
alter table public.mc_admins enable row level security;

-- ★ 把 'chenan2000285' 改成你游戏里注册的用户名（小写，登录时用的那个）
insert into public.mc_admins (username) values ('chenan2000285') on conflict do nothing;

create or replace function public.mc_is_admin() returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.mc_admins a
    where a.username = lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'username', ''))
  )
$$;

-- ---------- 2. 公告 / 新闻 ----------
create table if not exists public.mc_news (
  id bigserial primary key,
  title text not null default '',
  body text not null default '',
  pin boolean not null default false,
  imp boolean not null default false,     -- 重要：标题前会有一根红线
  draft boolean not null default false,   -- 草稿：只有作者看得到
  gift jsonb,                             -- 公告里的礼物（点击领取）
  author text,
  at bigint not null default 0,           -- 发布时间（毫秒）
  created_at timestamptz not null default now()
);
alter table public.mc_news enable row level security;

drop policy if exists mc_news_read on public.mc_news;
create policy mc_news_read on public.mc_news for select using (not draft);

-- 列表（公开，不需要登录）
create or replace function public.mc_news_list() returns setof public.mc_news language sql stable as $$
  select * from public.mc_news where not draft order by pin desc, at desc limit 60
$$;

-- 作者看全部（含草稿）
create or replace function public.mc_news_admin_list() returns setof public.mc_news language plpgsql security definer as $$
begin
  if not public.mc_is_admin() then raise exception '只有作者能看草稿'; end if;
  return query select * from public.mc_news order by pin desc, at desc limit 200;
end $$;

-- 写 / 改公告
create or replace function public.mc_news_save(
  p_id bigint, p_title text, p_body text, p_pin boolean, p_imp boolean, p_draft boolean, p_gift jsonb
) returns public.mc_news language plpgsql security definer as $$
declare v public.mc_news; t bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not public.mc_is_admin() then raise exception '只有作者能写公告'; end if;
  if p_id is null then
    insert into public.mc_news (title, body, pin, imp, draft, gift, author, at)
    values (coalesce(p_title, ''), coalesce(p_body, ''), coalesce(p_pin, false), coalesce(p_imp, false), coalesce(p_draft, false), p_gift,
            lower(auth.jwt() -> 'user_metadata' ->> 'username'), t)
    returning * into v;
  else
    update public.mc_news set title = coalesce(p_title, title), body = coalesce(p_body, body), pin = coalesce(p_pin, pin),
      imp = coalesce(p_imp, imp), draft = coalesce(p_draft, draft), gift = p_gift, at = t
      where id = p_id returning * into v;
  end if;
  return v;
end $$;

create or replace function public.mc_news_delete(p_id bigint) returns jsonb language plpgsql security definer as $$
begin
  if not public.mc_is_admin() then raise exception '只有作者能删公告'; end if;
  delete from public.mc_news where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 公告礼物：每个账号每条只能领一次
create table if not exists public.mc_gifts (
  user_id uuid not null references auth.users(id) on delete cascade,
  news_id bigint not null references public.mc_news(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, news_id)
);
alter table public.mc_gifts enable row level security;
drop policy if exists mc_gifts_own on public.mc_gifts;
create policy mc_gifts_own on public.mc_gifts for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.mc_gift_claim(p_id bigint) returns jsonb language plpgsql security definer as $$
declare n public.mc_news; got boolean;
begin
  if auth.uid() is null then return jsonb_build_object('error', '请先登录'); end if;
  select * into n from public.mc_news where id = p_id and not draft;
  if n is null then return jsonb_build_object('error', '没有这条公告'); end if;
  if n.gift is null then return jsonb_build_object('error', '这条公告没有礼物'); end if;
  select exists (select 1 from public.mc_gifts g where g.user_id = auth.uid() and g.news_id = p_id) into got;
  if got then return jsonb_build_object('error', '这份礼物你已经领过了'); end if;
  insert into public.mc_gifts (user_id, news_id) values (auth.uid(), p_id);
  return jsonb_build_object('ok', true, 'gift', n.gift);
end $$;

-- 我是谁（前端判断是不是作者用）
create or replace function public.mc_whoami() returns jsonb language sql stable security definer as $$
  select jsonb_build_object('admin', public.mc_is_admin(), 'username', lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'username', '')))
$$;

-- ---------- 3. 股东名单 ----------
create table if not exists public.mc_shareholders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  no bigint generated always as identity,
  joined_at timestamptz not null default now()
);
alter table public.mc_shareholders enable row level security;
drop policy if exists mc_sh_read on public.mc_shareholders;
create policy mc_sh_read on public.mc_shareholders for select using (true);

create or replace function public.mc_shareholders_list(p_after bigint default null, p_limit int default 120)
returns jsonb language sql stable as $$
  with allrows as (select username, no from public.mc_shareholders),
       fresh as (select username, no from public.mc_shareholders where p_after is null or no > p_after order by no desc limit least(coalesce(p_limit,120), 300))
  select jsonb_build_object(
    'count', (select count(*) from allrows),
    'seq', (select coalesce(max(no), 0) from allrows),
    'names', coalesce((select jsonb_agg(username) from (select username from public.mc_shareholders order by random() limit 80) s), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_array(username, no)) from fresh), '[]'::jsonb),
    'add', coalesce((select jsonb_agg(jsonb_build_array(username, no)) from fresh where p_after is not null), '[]'::jsonb)
  )
$$;

create or replace function public.mc_shareholders_me() returns jsonb language sql stable security definer as $$
  select jsonb_build_object(
    'in', exists (select 1 from public.mc_shareholders where user_id = auth.uid()),
    'name', (select username from public.mc_shareholders where user_id = auth.uid()),
    'no', (select no from public.mc_shareholders where user_id = auth.uid()),
    'count', (select count(*) from public.mc_shareholders)
  )
$$;

create or replace function public.mc_shareholders_join() returns jsonb language plpgsql security definer as $$
declare u text;
begin
  if auth.uid() is null then return jsonb_build_object('error', '请先登录'); end if;
  u := lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'username', ''));
  if u = '' then return jsonb_build_object('error', '账号里没有用户名'); end if;
  insert into public.mc_shareholders (user_id, username) values (auth.uid(), u) on conflict (user_id) do nothing;
  return jsonb_build_object('in', true,
                            'name', (select username from public.mc_shareholders where user_id = auth.uid()),
                            'no', (select no from public.mc_shareholders where user_id = auth.uid()),
                            'count', (select count(*) from public.mc_shareholders));
end $$;

create or replace function public.mc_shareholders_leave() returns jsonb language plpgsql security definer as $$
begin
  if auth.uid() is null then return jsonb_build_object('error', '请先登录'); end if;
  delete from public.mc_shareholders where user_id = auth.uid();
  return jsonb_build_object('in', false, 'count', (select count(*) from public.mc_shareholders));
end $$;

-- ---------- 4. 开头几条公告（内容可以直接在游戏里改；不想要就删掉这 3 个 insert） ----------
insert into public.mc_news (title, body, pin, imp, author, at) values
  ('云存档回来了', E'登录账号后，世界会自动上传到云端，换设备也能接着玩。\n\n多人游戏也默认走本地网络了：开一个单人世界，暂停 → 开房间。', true, true, 'chenan2000285', (extract(epoch from now()) * 1000)::bigint),
  ('创建世界不再卡在「区块 69」', E'以前加载时要求周围的区块全部画完才算好，缺一块就永远差一点。现在地形生成出来就能进，剩下的边玩边加载。', false, true, 'chenan2000285', (extract(epoch from now()) * 1000 - 3600000)::bigint),
  ('本地网络房间', E'多人游戏默认只显示这台设备上开的房间，不经过服务器。\n同一 Wi-Fi 的另一台手机暂时看不到，需要中转服务，后续再补。', false, false, 'chenan2000285', (extract(epoch from now()) * 1000 - 7200000)::bigint)
on conflict do nothing;

-- ---------- 完成 ----------
-- 检查：select * from public.mc_news;
