-- =====================================================================
-- Gantian untuk tamu (adik): siapa yang mencatat, nama pemilik, dan dompet untuk catatan tamu.
-- Jalankan di Supabase SQL Editor SEBELUM membagikan link Gantian. Aman dijalankan ulang.
-- =====================================================================

-- Siapa yang membuat catatan. Yang lama dianggap dari pemilik.
alter table public.gantian
  add column if not exists dibuat_oleh text not null default 'pemilik' check (dibuat_oleh in ('pemilik', 'tamu'));

-- Nama pemilik di mata tamu, dan dompet tempat catatan tamu yang menyentuh uang pemilik dicatat.
alter table public.gantian_setting
  add column if not exists nama_pemilik text not null default 'Kakak' check (length(btrim(nama_pemilik)) > 0),
  add column if not exists dompet_tamu uuid references public.dompet (id) on delete set null;
