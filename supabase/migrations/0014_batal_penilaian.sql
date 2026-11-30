-- Status "batal", penilaian tempat (bintang per aspek), dan catatan kegiatan.
alter table public.kegiatan drop constraint if exists kegiatan_status_check;
alter table public.kegiatan add constraint kegiatan_status_check check (status in ('rencana', 'terlaksana', 'batal'));
alter table public.kegiatan add column if not exists nilai jsonb;
alter table public.kegiatan add column if not exists catatan text;

-- Yang sudah di Histori (terlaksana maupun batal) tidak bisa diubah atau dihapus.
create or replace function public.guard_terlaksana() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'rencana' then
      raise exception 'Kegiatan yang sudah di Histori tidak bisa dihapus';
    end if;
    return old;
  end if;

  if old.status <> 'rencana' and (
       new.status <> old.status
    or new.tanggal <> old.tanggal
    or new.jam <> old.jam
    or new.kegiatan <> old.kegiatan
    or new.lokasi <> old.lokasi
    or new.budget <> old.budget
  ) then
    raise exception 'Kegiatan yang sudah di Histori tidak bisa diubah';
  end if;
  return new;
end $$;
