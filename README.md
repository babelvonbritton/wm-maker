# Watermark Maker

Alat web kecil untuk menambahkan watermark teks secara diagonal ke seluruh foto,
langsung di perangkat pengguna. Foto tidak pernah diunggah ke server.

Live: https://wm-maker.bvbritton.bond

## Fitur

- Teks watermark custom (placeholder `watermark`, maksimal 40 karakter),
  tersimpan di browser pengguna.
- Pilih sampai 20 foto sekaligus, diproses berurutan di perangkat.
- Hasil JPG bernama `wm-maker-{timestamp}.jpg`, sisi terpanjang maksimal
  3600 piksel, orientasi foto (EXIF) dihormati.
- Simpan ke Foto lewat share sheet, unduh satu per satu, atau unduh semua
  sebagai ZIP dengan visual progress.
- Mode terang/gelap dengan switcher di header, mengikuti sistem secara default.
- PWA: bisa dipasang ke home screen dan dipakai offline setelah kunjungan pertama.
  Tombol pasang di header dan banner memakai prompt native di Android Chrome,
  serta panduan langkah Share lalu Tambahkan ke Layar Utama di iOS Safari.
- Pratinjau link Open Graph dan twitter card untuk kiriman WhatsApp dan sejenisnya.
- Metadata hasil bisa ditelusuri: EXIF (Artist, Copyright, ImageDescription,
  Software, tanggal, XP fields, UserComment) dan XMP (creator, rights, credit,
  CreatorTool) berisi teks watermark, nama berkas hasil dan sumber, serta waktu
  pembuatan. Metadata lokasi foto asli tidak ikut terbawa.

## Struktur

- `index.html` halaman utama
- `assets/style.css` tema petrol dan kunyit, mode terang dan gelap
- `assets/app.js` antarmuka dan alur aplikasi
- `assets/watermark.js` pemrosesan foto dan stempel watermark di canvas
- `assets/zip.js` pembuat arsip ZIP tanpa library eksternal
- `sw.js` service worker offline
- `manifest.webmanifest` manifest PWA

Tanpa framework dan tanpa build step. Deploy ke GitHub Pages lewat
`.github/workflows/pages.yml` setiap push ke `main`.

## Versi

v1.2.0
