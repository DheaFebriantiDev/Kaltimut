# Kaltimut

Aplikasi web statis interaktif **Pertidaksamaan Linear dan Harga Mutlak** untuk mempelajari serta menyelesaikan pertidaksamaan linear ($ax + b \;\square\; c$) dan harga mutlak ($|ax + b| \;\square\; c$) lengkap dengan perhitungan rasional eksak, langkah penyelesaian aljabar, notasi selang & himpunan penyelesaian, visualisasi garis bilangan, dan grafik Kartesius.

## Struktur Proyek

- `index.html` — Halaman beranda, simulasi interaktif, ringkasan konsep, dan galeri contoh soal.
- `solver.html` — Kalkulator penyelesaian pertidaksamaan linear & harga mutlak.
- `css/` — Stylesheet aplikasi (`style.css`, `landing.css`).
- `js/` — Mesin solver rasional eksak, visualisasi SVG, interaksi UI, dan unit test.

## Menjalankan Unit Test

Pastikan Node.js terpasang, lalu jalankan:

```bash
node js/solver.test.js
```

## Penyusun

**Dhea Febrianti**
