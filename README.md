# Orbit360 React

Aplikasi React statis ini menggunakan sembilan halaman di folder `mockup/` sebagai sumber desain dan logika demo. `index.html` membuka halaman login. Navigasi memakai hash agar halaman dapat dibuka langsung di GitHub Pages.

## Jalankan lokal

Jalankan server HTTP dari root repo, misalnya `py -m http.server 8000 --bind 127.0.0.1` jika Python tersedia. Buka `http://localhost:8000/`. Tombol email demo ada di halaman login.

## GitHub Pages + Supabase

1. Terapkan migration dan siapkan akun HR serta departemen di Supabase. Aplikasi menyiapkan satu siklus saat penugasan pertama disimpan. [Panduan setup Supabase](supabase/README.md).
2. Di GitHub, set **Settings → Pages → Source → GitHub Actions**. Di **Settings → Secrets and variables → Actions → Variables**, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` dengan URL proyek dan publishable key.
3. Push ke `main` atau jalankan workflow **Deploy to GitHub Pages**. Workflow membangun frontend dari `mockup/` dalam mode Supabase.

Setelah login HR, buka **Employees → Import** atau **Assignments → Upload Excel / CSV**. Unduh template dari halaman tersebut. Browser membaca sheet pertama dan mengirim baris data ke Supabase.

**Executive dashboard** menampilkan hasil agregat dari Supabase untuk periode aktif, atau periode terakhir jika semuanya sudah ditutup.

Bagikan URL aplikasi dengan akhiran `/#/feedback` untuk mengumpulkan respons publik. Peserta memasukkan email, mengisi kuesioner, dan mengirim respons. [Panduan formulir publik](supabase/README.md#formulir-publik).

Karyawan membuka penugasan pribadi lewat tab **Employee** dan tautan yang dikirim ke email. [Panduan setup login karyawan](supabase/README.md#2-uji-dengan-data-fiktif).
