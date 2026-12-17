# Orbit360 React

Aplikasi React statis ini menggunakan sembilan halaman di folder `mockup/` sebagai sumber desain dan logika demo. `index.html` membuka halaman login. Navigasi memakai hash agar halaman dapat dibuka langsung di GitHub Pages.

## Jalankan lokal

Jalankan server HTTP dari root repo, misalnya `py -m http.server 8000 --bind 127.0.0.1` jika Python tersedia. Buka `http://localhost:8000/`. Tombol email demo ada di halaman login.

## GitHub Pages

Push repo ke GitHub lalu pilih **Settings → Pages → Deploy from a branch**. Pilih branch `main` dengan folder `/ (root)`. Aplikasi menggunakan file React yang ada di folder mockup, sehingga tidak memerlukan npm atau build.

Login, data, dan pengiriman kuesioner mengikuti logika demo dari mockup. Aplikasi tidak terhubung ke backend.

