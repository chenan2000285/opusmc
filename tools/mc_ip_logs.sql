-- 访问/登录 IP 与设备记录表（用于封禁追查）
create table if not exists public.mc_ip_logs (
  id bigserial primary key, username text, user_id uuid, ip text, country text,
  user_agent text, device_id text, page text, created_at timestamptz not null default now());
create index if not exists mc_ip_logs_username_idx on public.mc_ip_logs (username);
create index if not exists mc_ip_logs_ip_idx on public.mc_ip_logs (ip);
create index if not exists mc_ip_logs_device_idx on public.mc_ip_logs (device_id);
alter table public.mc_ip_logs enable row level security;
drop policy if exists mc_ip_logs_ins on public.mc_ip_logs;
create policy mc_ip_logs_ins on public.mc_ip_logs for insert to anon, authenticated with check (true);
grant insert on public.mc_ip_logs to anon, authenticated;
grant usage, select on sequence public.mc_ip_logs_id_seq to anon, authenticated;
