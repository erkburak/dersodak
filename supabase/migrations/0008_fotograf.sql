-- Fotoğraftan çalışma: birkaç fotoğraf tek kaynakta toplanır, her fotoğraf bir sayfadır.
alter table public.documents drop constraint if exists documents_source_type_check;
alter table public.documents add constraint documents_source_type_check check (source_type in ('dosya','youtube','metin','foto'));

update public.credit_rules set label = 'Taranmış sayfa / fotoğraf okuma (her 3 sayfa)' where task = 'ocr_sayfa';
