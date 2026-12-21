# Joglosemar Transit Sim — versi web yang bisa dipasang

Game simulator 3D: jadi masinis (KRL EA202, JR 205, Tokyo Metro 6000/7000, MRT, LRT) dan sopir bus
(Trans Jogja, Trans Semarang, Batik Solo Trans, Trans Jateng). Semua pustaka dan huruf sudah ada di folder ini,
jadi setelah dibuka sekali, game bisa dimainkan tanpa internet.

## Main di komputer sendiri
Browser tidak mengizinkan modul JavaScript dibuka langsung dari `file://`, jadi jalankan server kecil:

```
cd joglosemar-transit
python3 -m http.server 8000
```

Lalu buka http://localhost:8000 di Chrome/Firefox.

## Pasang di HP (PWA)
1. Unggah isi folder ini ke hosting statis HTTPS, misalnya GitHub Pages
   (repo baru → upload semua file → Settings → Pages → branch `main`, folder `/root`).
2. Buka alamatnya di Chrome Android → menu ⋮ → **Instal aplikasi / Tambahkan ke layar utama**.
   Game tampil layar penuh, landscape, dan tetap jalan offline.

## Jadikan APK
1. Setelah online di HTTPS (langkah di atas), buka https://www.pwabuilder.com dan masukkan alamat game.
2. Pilih **Package for stores → Android**, unduh paketnya, lalu pasang file `.apk` di HP
   (izinkan "instal dari sumber tidak dikenal").

## Kontrol
- Masinis: W/↑ tenaga, S/↓ rem, E rem darurat, Spasi klakson, A/D pintu kiri/kanan, C kamera, O mode otomatis.
- Sopir bus: W gas, S rem, A/D setir, Q/E sein, F pintu, Spasi klakson (tahan = telolet), R mundur, C kamera, O autopilot.
- HP/tablet: kontrol sentuh muncul otomatis.

## Lisensi aset
- Model 3D mobil, orang, pohon, lampu jalan, rambu, gedung apartemen: Quaternius — CC0 1.0.
- Rumah kecil, sepeda motor, truk: Kenney (City Builder & Racing Starter Kit) — MIT, © Kenney.
- three.js r170 — MIT (lihat `vendor/THREE_LICENSE.txt`).
- Huruf Barlow & Barlow Condensed — SIL Open Font License 1.1 (lihat `fonts/OFL-Barlow.txt`).
- Kereta, bus, stasiun, halte, livery, suara dan pengumuman dibuat prosedural di dalam game.
  Nama operator dan warna livery dipakai sebagai keterangan; logo resmi tidak direproduksi.
  Rute "what-if" adalah rekaan.
