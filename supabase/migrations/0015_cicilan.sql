-- =====================================================================
-- Menu Cicilan: kartu kredit, paylater, KTA, dan cicilan bertenor lainnya.
-- Jalankan di Supabase SQL Editor SEBELUM memakai menu Cicilan. Aman dijalankan ulang.
-- RLS aktif tanpa policy: hanya server (service role) yang bisa mengakses.
-- Semua nominal dalam rupiah bulat.
-- =====================================================================

create table if not exists public.installment_groups (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (length(btrim(name)) > 0),
  kind                  text not null default 'cc' check (kind in ('cc', 'paylater', 'kta', 'other')),
  due_day               integer not null default 1 check (due_day between 1 and 31),
  interest_pct          numeric not null default 0,   -- bunga per bulan atas sisa
  min_pct               numeric not null default 0,
  min_floor             bigint not null default 0,
  min_with_installments boolean not null default false,
  late_fee_pct          numeric not null default 0,
  late_fee_min          bigint not null default 0,
  late_fee_max          bigint not null default 0,
  statement_month       text,                         -- bulan jatuh tempo lembar tagihan
  statement_total       bigint,
  min_payment           bigint,
  pay_note              text,                         -- bayar ke mana
  created_at            timestamptz not null default now()
);

create table if not exists public.installments (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.installment_groups (id) on delete cascade,
  name            text not null,
  principal       bigint not null default 0 check (principal >= 0),
  rate_pct        numeric not null default 0 check (rate_pct >= 0),
  tenor           integer not null check (tenor between 1 and 360),
  monthly_amount  bigint not null check (monthly_amount > 0),
  start_month     text not null check (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  track_from      text check (track_from is null or track_from ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  note            text,
  created_at      timestamptz not null default now()
);

create table if not exists public.installment_payments (
  id             uuid primary key default gen_random_uuid(),
  group_id       uuid not null references public.installment_groups (id) on delete cascade,
  month          text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),  -- bulan tagihan yang dibayar
  amount         bigint not null check (amount > 0),
  -- bagian yang melunasi cicilan; sisanya untuk belanja non-cicilan di lembar tagihan
  porsi_cicilan  bigint not null check (porsi_cicilan >= 0),
  paid_on        date not null default current_date,
  created_at     timestamptz not null default now()
);

create index if not exists installments_group_idx on public.installments (group_id);
create index if not exists installment_payments_group_idx on public.installment_payments (group_id, month);

alter table public.installment_groups   enable row level security;
alter table public.installments         enable row level security;
alter table public.installment_payments enable row level security;

-- Uang keluar yang berasal dari menu Cicilan. Bila kartunya dihapus, uang keluarnya tetap ada (kolom jadi kosong).
alter table public.transaksi
  add column if not exists cicilan_bayar_id uuid references public.installment_payments (id) on delete set null;

-- Bayar + catat pengeluaran dalam satu transaksi database. p_dompet null = tidak dicatat di Uang.
create or replace function public.bayar_cicilan(
  p_group uuid, p_month text, p_amount bigint, p_porsi bigint, p_paid_on date, p_dompet uuid, p_keterangan text
) returns void
language plpgsql as $$
declare
  baru uuid;
begin
  insert into public.installment_payments (group_id, month, amount, porsi_cicilan, paid_on)
  values (p_group, p_month, p_amount, p_porsi, p_paid_on)
  returning id into baru;

  if p_dompet is not null then
    insert into public.transaksi (tanggal, jenis, jumlah, keterangan, dompet_id, kewajiban, cicilan_bayar_id)
    values (p_paid_on, 'keluar', p_amount, p_keterangan, p_dompet, true, baru);
  end if;
end $$;

-- Hapus pembayaran beserta pengeluarannya di Uang.
create or replace function public.hapus_bayar_cicilan(p_id uuid) returns void
language plpgsql as $$
begin
  delete from public.transaksi where cicilan_bayar_id = p_id;
  delete from public.installment_payments where id = p_id;
end $$;

revoke all on function public.bayar_cicilan(uuid, text, bigint, bigint, date, uuid, text) from public, anon, authenticated;
revoke all on function public.hapus_bayar_cicilan(uuid) from public, anon, authenticated;
grant execute on function public.bayar_cicilan(uuid, text, bigint, bigint, date, uuid, text) to service_role;
grant execute on function public.hapus_bayar_cicilan(uuid) to service_role;
