# Orbit360 di Supabase

Implementasi ini mengikuti dokumen 01–06 di [docs](../docs). Proyek memiliki sembilan tabel, satu view untuk Data API, empat view internal untuk pelaporan, dan delapan RPC publik dengan akses sesuai peran. Dashboard dan laporan individu memakai sumber rating yang sama.

## 1. Jalankan migration lewat SQL Editor

1. Buka proyek Supabase tujuan. Untuk pengujian, pilih proyek terpisah yang belum berisi data asli.
2. Buka **SQL Editor** → **New query**. Jalankan sebagai role database `postgres`. Project URL dan Publishable Key dipakai oleh aplikasi, sementara SQL Editor memakai akses proyek dari dashboard.
3. Untuk setiap file berikut, salin isi file secara utuh ke query baru, klik **Run**, dan pastikan query berhasil sebelum melanjutkan. Setiap file menggunakan transaksi sendiri.

   | Urutan | File | Isi |
   | --- | --- | --- |
   | 1 | [20261218000100_schema.sql](migrations/20261218000100_schema.sql) | Tabel, relasi, constraints, indexes, RLS dasar |
   | 2 | [20261218000200_security_and_assignment_view.sql](migrations/20261218000200_security_and_assignment_view.sql) | Role helpers, policies, permissions, V1 |
   | 3 | [20261218000300_assessment_rpcs.sql](migrations/20261218000300_assessment_rpcs.sql) | R1, R2, R7, R8 |
   | 4 | [20261218000400_reporting.sql](migrations/20261218000400_reporting.sql) | View internal dan R3–R6 |
   | 5 | [20261218000500_initial_questionnaire.sql](migrations/20261218000500_initial_questionnaire.sql) | Versi 1, 10 pertanyaan, lima label rating, threshold 3 |

4. Jalankan pemeriksaan berikut. Hasil yang diharapkan adalah versi 1 dengan 10 pertanyaan, tujuh rating dan tiga teks.

   ```sql
   select v.version, count(q.id) as questions,
     count(*) filter (where q.type = 'rating') as ratings,
     count(*) filter (where q.type = 'text') as text_questions
   from public.questionnaire_versions v
   join public.questions q on q.version_id = v.id
   group by v.version;
   ```

5. Catat kelima file yang sudah berhasil dijalankan. Jika satu file gagal, berhenti dan perbaiki error di file itu sebelum mencoba ulang. Eksekusi manual melalui SQL Editor tidak mencatat file ke riwayat migration Supabase CLI. Jika beralih ke CLI nanti, rekonsiliasi riwayat migration dengan database sebelum menjalankan `db push`.

## 2. Uji dengan data fiktif

1. Di proyek pengujian yang sudah menjalankan kelima migration, jalankan [seed.sql](seed.sql) sekali di SQL Editor. Seed berisi dua departemen, tujuh karyawan fiktif, satu periode, dan tujuh assignments dengan status yang bervariasi. Maya memiliki tiga respons yang sudah dikirim dan hasilnya terlihat. Tono memiliki satu respons yang sudah dikirim dan hasil individunya tersembunyi.
2. Jalankan [database_smoke.sql](tests/database_smoke.sql) sebagai `postgres` pada proyek pengujian tersebut. Skrip membuat akun Auth sementara di dalam transaksi, mensimulasikan klaim tiap pengguna, dan me-rollback seluruh perubahan tes. Seed tetap tersedia untuk pengujian berikutnya.
3. Untuk pengujian Auth sungguhan, aktifkan **Anonymous Sign-Ins**, nonaktifkan pendaftaran email publik, dan buat akun HR melalui **Authentication → Users**. Ambil UUID akun Auth lalu daftarkan perannya di SQL Editor.

   ```sql
   insert into public.hr_users (auth_user_id, role)
   values ('<UUID akun HR yang sudah dibuat>', 'hr_admin');
   ```

   Gunakan `hr_viewer` untuk akun uji Viewer. Email fiktif untuk alur karyawan antara lain `dina@example.test` dan `rafi@example.test`.

## 3. Siapkan master data produksi

1. Buat departemen resmi dan daftarkan akun HR yang berwenang. Migration produksi hanya mengisi kuesioner awal dan pengaturan default.
2. Buat satu periode resmi di `public.assessment_periods` dengan nama dan tanggal yang disepakati, status `active`, dan `questionnaire_version_id` milik versi yang dipilih. Tanggal deadline bersifat informatif. Untuk menghentikan pengisian, ubah status periode menjadi `closed`.
3. Sebelum memakai data sungguhan, validasi alur Auth dan Data API di proyek pengujian. Baseline dokumen mengizinkan login karyawan tanpa bukti pemilikan email. Orang yang mengetahui email aktif bisa masuk atas nama karyawan tersebut. Agregat organisasi dan departemen juga tetap mencakup leader yang hasil individunya tersembunyi. Kedua keputusan ini tercatat sebagai Q2 dan Q7 di dokumen 01 dan 05.

## Catatan kontrak

- `assignment_overview` memakai `security_invoker`. Karyawan mendapat jumlah jawaban sendiri. HR mendapat nol dan tidak bisa membaca tabel jawaban.
- Pada R2, setiap pertanyaan dari versi yang dipakai periode wajib dijawab. Versi awal selalu punya 10 pertanyaan. R8 mengikuti baseline Q5 yang mengizinkan versi baru dengan jumlah pertanyaan berbeda. Payload `INCOMPLETE_ANSWERS` menaruh `missing_question_ids` di detail error.
- R6 mengembalikan array kosong untuk leader di bawah ambang atau yang tidak ditemukan. Caller selain HR Admin mendapat `FORBIDDEN`.
- Pelaporan memakai periode aktif bila tersedia dan periode terbaru bila semuanya ditutup. Operasi yang membutuhkan satu periode tetap mengikuti baseline satu periode.
- Tidak ada endpoint laporan tambahan. View internal berada di schema `orbit_private` dan akses langsungnya dicabut dari role klien.
- Untuk banner closed pada 04 §2, `assignment_overview` mengikuti daftar kolom V1 dalam dokumen 03. Saat integrasi, status suatu periode dapat dibaca dari `assessment_periods` dengan `period_id` dari V1. Query Q1 yang khusus mencari periode aktif tetap dipakai di layar yang menampilkan siklus aktif.

Referensi resmi: [Database Functions](https://supabase.com/docs/guides/database/functions), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), dan [Anonymous Sign-In Access Control](https://supabase.com/docs/guides/auth/auth-anonymous/access-control).

