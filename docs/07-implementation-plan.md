# 07 — Implementation Plan

Catatan progres untuk Orbit360. Folder `docs/` dan `mockup/docs/` memiliki isi dokumen 01–06 yang sama. File Implementation Plan terpisah belum ditemukan saat fase database dimulai.

| Fase | Status | Hasil |
| --- | --- | --- |
| 1. Desain dan cross-validation | Selesai | Dokumen 01–06 menjadi baseline schema, kontrak API, mapping UI, dan akses. |
| 2. Database Supabase | Selesai di repo | [Lima migration](../supabase/migrations) mencakup sembilan tabel, indeks, kuesioner awal, view, RLS, grants, dan delapan RPC. |
| 2a. Data dan verifikasi pengujian | Lulus di PostgreSQL lokal | [Seed](../supabase/seed.sql) terpisah dari production migration. [Uji SQL](../supabase/tests/database_smoke.sql) dijalankan dengan PostgreSQL tertanam (PGlite), role Supabase dan klaim JWT simulasi. |
| 2b. Penerapan dan verifikasi proyek Supabase | Menunggu penerapan | Jalankan [panduan SQL Editor](../supabase/README.md). Verifikasi Auth dan PostgREST pada proyek pengujian sebelum memasukkan data produksi. |
| 3. Integrasi frontend | Belum dimulai | Hubungkan alur Auth dan operasi A1–A3, Q1–Q7, V1, dan R1–R8 sesuai dokumen 03–04 setelah fase database diverifikasi. |

## Keputusan fase database

- Baseline Q2, Q5, Q7, Q8, Q13 dan Q14 dipertahankan. Implikasi login email tanpa verifikasi serta agregat pada departemen kecil dijelaskan dalam panduan.
- Tambahan view pelaporan bersifat internal agar daftar endpoint Data API tetap sesuai dokumen 03.
- UI dan service frontend tidak diubah dalam fase ini. Tidak ada migration yang dijalankan ke proyek Supabase pengguna.

