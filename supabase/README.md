# Orbit360 di Supabase

Implementasi ini mengikuti dokumen 01–06 di [docs](../docs). Proyek memiliki sembilan tabel, satu view untuk Data API, empat view internal untuk pelaporan, dan RPC dengan akses sesuai peran. Dashboard dan laporan individu memakai sumber rating yang sama.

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
   | 6 | [20261218000600_spreadsheet_import.sql](migrations/20261218000600_spreadsheet_import.sql) | Impor karyawan dan assignment untuk akun HR |
   | 7 | [20261218000700_anonymous_feedback_reports.sql](migrations/20261218000700_anonymous_feedback_reports.sql) | Laporan dengan feedback anonim |
   | 8 | [20261218000800_verified_employee_sign_in.sql](migrations/20261218000800_verified_employee_sign_in.sql) | Akses karyawan lewat email yang sudah diverifikasi |
   | 9 | [20261218000900_single_feedback_cycle.sql](migrations/20261218000900_single_feedback_cycle.sql) | Siklus tunggal yang dibuat otomatis saat penugasan pertama |
   | 10 | [20261218001000_mapping_employee_registration.sql](migrations/20261218001000_mapping_employee_registration.sql) | Pendaftaran email karyawan baru dari Mapping 360 Feedback |
   | 11 | [20261218001100_public_feedback.sql](migrations/20261218001100_public_feedback.sql) | Kuesioner dan pengiriman respons publik |
   | 12 | [20261218001200_disable_public_feedback.sql](migrations/20261218001200_disable_public_feedback.sql) | Menutup akses ke formulir publik |
   | 13 | [20261218001300_direct_employee_sign_in.sql](migrations/20261218001300_direct_employee_sign_in.sql) | Login karyawan langsung dengan email, tanpa inbox |
   | 14 | [20261218001400_assignment_relationships.sql](migrations/20261218001400_assignment_relationships.sql) | Relasi kerja pada assignment dan pengisian relasi lama lewat impor ulang |
   | 15 | [20261218001500_mapping_employee_name_conflicts.sql](migrations/20261218001500_mapping_employee_name_conflicts.sql) | Cegah impor profil dengan nama sama dan email berbeda |
   | 16 | [20261218001600_evaluatees_without_email.sql](migrations/20261218001600_evaluatees_without_email.sql) | Tambahkan orang yang dinilai berdasarkan nama, tanpa email |
   | 17 | [20261218001700_remove_report_response_threshold.sql](migrations/20261218001700_remove_report_response_threshold.sql) | Tampilkan hasil sejak respons pertama, tanpa nama atau email penilai |

4. Jalankan pemeriksaan berikut. Hasil yang diharapkan adalah versi 1 dengan 10 pertanyaan, tujuh rating dan tiga teks.

   ```sql
   select v.version, count(q.id) as questions,
     count(*) filter (where q.type = 'rating') as ratings,
     count(*) filter (where q.type = 'text') as text_questions
   from public.questionnaire_versions v
   join public.questions q on q.version_id = v.id
   group by v.version;
   ```

5. Catat file yang sudah berhasil dijalankan. Jika satu file gagal, berhenti dan perbaiki error di file itu sebelum mencoba ulang. Eksekusi manual melalui SQL Editor tidak mencatat file ke riwayat migration Supabase CLI. Jika beralih ke CLI nanti, rekonsiliasi riwayat migration dengan database sebelum menjalankan `db push`.

Jika upload menampilkan `PGRST202` untuk `import_feedback_mapping`, pastikan migration 9 dan 10 sudah dijalankan di proyek yang dipakai aplikasi. Migration 10 juga meminta PostgREST memuat ulang schema cache ketika transaksi berhasil. [Panduan reload schema Supabase](https://supabase.com/kb/troubleshooting/refresh-postgrest-schema)

Jika konfirmasi impor menampilkan `function public.import_assignments(uuid, jsonb) does not exist`, jalankan ulang [migration 6](migrations/20261218000600_spreadsheet_import.sql). File itu memasang fungsi dasar yang dipanggil oleh migration 9. Setelah berhasil, ulangi konfirmasi impor.

## 2. Uji dengan data fiktif

1. Di proyek pengujian yang sudah menjalankan semua migration, jalankan [seed.sql](seed.sql) sekali di SQL Editor. Seed berisi dua departemen, tujuh karyawan fiktif, satu periode, dan tujuh assignments dengan status yang bervariasi. Hasil Maya berisi tiga respons dan hasil Tono berisi satu respons.
2. Jalankan [database_smoke.sql](tests/database_smoke.sql) sebagai `postgres` pada proyek pengujian tersebut. Skrip membuat akun Auth sementara di dalam transaksi, mensimulasikan klaim tiap pengguna, dan me-rollback seluruh perubahan tes. Seed tetap tersedia untuk pengujian berikutnya.
3. Untuk pengujian Auth sungguhan, buat akun HR melalui **Authentication → Users**. Ambil UUID akun Auth lalu daftarkan perannya di SQL Editor.

   ```sql
   insert into public.hr_users (auth_user_id, role)
   values ('<UUID akun HR yang sudah dibuat>', 'hr_admin');
   ```

   Gunakan `hr_viewer` untuk akun uji Viewer.

4. Aktifkan **Authentication → Sign In / Providers → Allow anonymous sign-ins**. Karyawan tidak perlu didaftarkan di **Authentication → Users**, cukup ada di tabel **Employees** dengan status aktif.
5. Buka tab **Employee**, masukkan email karyawan aktif, lalu klik **Continue**. Login langsung terjadi tanpa email dan tanpa password.

   > Catatan keamanan: tidak ada verifikasi kepemilikan email. Siapa pun yang tahu email karyawan bisa login sebagai karyawan itu. Akun HR tetap ditolak lewat jalur ini.

## 3. Siapkan master data produksi

1. Buat departemen resmi dan daftarkan akun HR yang berwenang. Migration produksi hanya mengisi kuesioner awal dan pengaturan default.
2. Unggah Mapping 360 Feedback dari halaman **Assignments**. Karyawan di kolom `Nama` dan `Email` mengisi assessment untuk orang-orang di kolom `Superior`, `Direct Reports`, dan `Peers` pada barisnya. Saat dikonfirmasi, baris dengan `Nama` dan `Email` baru menambah karyawan ke departemen **Unassigned**. Nama baru di kolom relasi ditambahkan sebagai orang yang bisa dinilai tanpa email. Penugasan pertama membuat siklus dengan kuesioner terbaru atau memakai siklus aktif yang sudah ada.
3. Sebelum memakai data sungguhan, validasi alur Auth dan Data API di proyek pengujian. Login karyawan memakai anonymous session dan RPC `employee_sign_in` yang mencocokkan email dengan data karyawan aktif, tanpa verifikasi inbox.

Setelah menerapkan migration 14 dan memperbarui frontend, unggah ulang workbook Mapping 360 Feedback yang asli untuk membuat assignment yang belum ada dan memperbarui relasi pada siklus aktif. Tinjau pratinjau dan konfirmasi impor. Assignment yang sudah ada mempertahankan status dan jawabannya.

## Akses peserta

Jika migration 11 sudah diterapkan, jalankan migration 12 untuk menutup akses Data API ke formulir publik. Setelah frontend terbaru di-deploy, URL lama `/#/feedback` akan mengarah ke portal karyawan. Bagikan URL `/#/employee/assessments` untuk akses peserta.

Respons publik yang pernah dikirim tersimpan di `public.public_feedback_responses` dan dapat diperiksa melalui Supabase SQL Editor atau Data API oleh akun HR Admin. Laporan per pemimpin dan status penugasan memakai respons dari alur penugasan pribadi.

## Catatan kontrak

- `assignment_overview` memakai `security_invoker`. Karyawan mendapat jumlah jawaban sendiri. HR mendapat nol dan tidak bisa membaca tabel jawaban.
- Pada R2, setiap pertanyaan dari versi yang dipakai periode wajib dijawab. Versi awal selalu punya 10 pertanyaan. R8 mengikuti baseline Q5 yang mengizinkan versi baru dengan jumlah pertanyaan berbeda. Payload `INCOMPLETE_ANSWERS` menaruh `missing_question_ids` di detail error.
- Migration 7 menghapus R6. Laporan individu menampilkan skor dan komentar yang sudah dikirim tanpa nama atau email penilai.
- Pelaporan memakai periode aktif bila tersedia dan periode terbaru bila semuanya ditutup. Operasi yang membutuhkan satu periode tetap mengikuti baseline satu periode.
- Tidak ada endpoint laporan tambahan. View internal berada di schema `orbit_private` dan akses langsungnya dicabut dari role klien.
- Untuk banner closed pada 04 §2, `assignment_overview` mengikuti daftar kolom V1 dalam dokumen 03. Saat integrasi, status suatu periode dapat dibaca dari `assessment_periods` dengan `period_id` dari V1. Query Q1 yang khusus mencari periode aktif tetap dipakai di layar yang menampilkan siklus aktif.

Referensi resmi: [Database Functions](https://supabase.com/docs/guides/database/functions), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), dan [Anonymous Sign-In Access Control](https://supabase.com/docs/guides/auth/auth-anonymous/access-control).

