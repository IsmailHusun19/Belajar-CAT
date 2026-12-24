# Belajar CAT

Aplikasi simulasi CAT CPNS (SKD dan SKB) berbasis React + Vite, dengan API Hono di Cloudflare Workers dan database Cloudflare D1.

> Repo ini hanya berisi source code. Bank soal, katalog formasi, akun, password, dan API key **tidak disertakan**. Semuanya diisi sendiri.

## Kebutuhan

- Node.js 22.12 atau lebih baru
- Akun Cloudflare (hanya untuk deploy)

## Menjalankan di komputer sendiri

1. Ambil kode dan pasang dependency:

   ```bash
   git clone https://github.com/IsmailHusun19/Belajar-CAT.git
   cd Belajar-CAT
   npm install
   ```

2. Salin `.dev.vars.example` menjadi `.dev.vars`, lalu isi:

   | Nama | Wajib | Kegunaan |
   |---|---|---|
   | `ADMIN_PASSWORD` | Ya | Password panel admin |
   | `ADMIN_PATH` | Ya | Alamat rahasia panel admin, tanpa garis miring |
   | `SESSION_SECRET` | Ya | Teks acak minimal 32 karakter |
   | `MIDTRANS_SERVER_KEY` | Tidak | Pembayaran Midtrans |
   | `RESEND_API_KEY` | Tidak | Kirim email lewat Resend |
   | `BREVO_API_KEY` | Tidak | Kirim email lewat Brevo |

   Untuk membuat `SESSION_SECRET`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Buat tabel database lokal:

   ```bash
   npm run db:migrate:local
   ```

4. Build dan jalankan:

   ```bash
   npm run preview
   ```

   Buka `http://localhost:8787`.

Saat mengubah tampilan, biarkan `npm run preview` berjalan, lalu jalankan `npm run dev` di terminal kedua dan buka alamat yang ditampilkan Vite. Permintaan `/api` diteruskan otomatis ke port 8787.

## Membuka panel admin

Buka `http://localhost:8787/<ADMIN_PATH>`, lalu masuk dengan `ADMIN_PASSWORD`. Login dikunci 15 menit setelah 5 kali salah password.

## Mengisi soal

Database awal kosong, jadi ujian baru bisa dikerjakan setelah soal diisi.

### Lewat panel admin

Buka tab **Formasi, Soal & Import**, lalu tambah soal satu per satu atau import JSON:

```json
{
  "formasi": [
    {
      "id": "contoh-formasi",
      "nama": "Contoh Formasi",
      "jenjang": "Ahli Pertama",
      "durasiMenit": 90,
      "totalSoal": 100,
      "kuota": { "Contoh Materi": 100 }
    }
  ],
  "questions": [
    {
      "id": "contoh-001",
      "kategori": "SKB",
      "formasi": "contoh-formasi",
      "subkategori": "Contoh Materi",
      "soal": "Tulis teks soal di sini",
      "gambar": null,
      "opsi": [
        { "teks": "Opsi benar", "skor": 5 },
        { "teks": "Opsi salah 1", "skor": 0 },
        { "teks": "Opsi salah 2", "skor": 0 },
        { "teks": "Opsi salah 3", "skor": 0 },
        { "teks": "Opsi salah 4", "skor": 0 }
      ],
      "pembahasan": "Tulis pembahasan di sini"
    }
  ]
}
```

- `kategori`: `TWK`, `TIU`, `TKP`, atau `SKB`. Isian `formasi` hanya untuk `SKB`.
- Setiap soal harus punya tepat 5 opsi.
- `TWK`, `TIU`, `SKB`: satu opsi bernilai 5, sisanya 0. `TKP`: kelima opsi bernilai 1 sampai 5 tanpa ada yang sama.
- Nama `subkategori` SKD dan jumlah soal yang dibutuhkan ada di `src/config/exam.js`.

### Lewat file

1. Simpan soal sebagai array JSON (isi `questions` saja) di `src/data/bank/`.
2. Jalankan `npm run validate` untuk memeriksa format dan kecukupan soal.
3. Jalankan `npm run db:seed:local`.

File JSON di folder itu sudah diabaikan Git sehingga tidak ikut ter-commit.

## Pembayaran dan email (opsional)

Atur dari panel admin:

- **Pembayaran & Tiket**: pilih QRIS atau Midtrans, lalu isi datanya. Untuk Midtrans, daftarkan `https://domain-anda/api/payments/webhook` sebagai alamat notifikasi. Gunakan mode sandbox saat mencoba.
- **Referral & Bagi Hasil**: isi email tujuan, penyedia email, dan API key.

## Deploy ke Cloudflare

1. Login dan buat database:

   ```bash
   npx wrangler login
   npx wrangler d1 create simulasi-cat-cpns-db
   ```

2. Di `wrangler.jsonc`, isi `database_id` dengan ID dari perintah tadi. Ganti domain di `routes` dengan domain Anda, atau hapus bagian `routes` untuk memakai alamat `workers.dev`.

3. Buat tabel di database produksi:

   ```bash
   npm run db:migrate:remote
   ```

4. Deploy, lalu simpan secret. Nilainya diketik saat diminta, bukan ditulis di file:

   ```bash
   npm run deploy
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put ADMIN_PATH
   npx wrangler secret put SESSION_SECRET
   ```

5. Isi soal lewat panel admin, atau jalankan `npm run db:seed:remote`.

Domain juga tertulis di `index.html`, `public/robots.txt`, `public/sitemap.xml`, dan `src/lib/scoreCard.js`. Sesuaikan kalau memakai domain sendiri.

## Perintah

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Server tampilan untuk pengembangan |
| `npm run preview` | Build lalu jalankan aplikasi lengkap secara lokal |
| `npm run build` | Build tampilan ke `dist/` |
| `npm run validate` | Periksa bank soal di `src/data/bank/` |
| `npm run test:qris` | Tes logika QRIS |
| `npm run deploy` | Build dan deploy ke Cloudflare |

## Keamanan

- Jangan commit `.dev.vars`, password, API key, bank soal, atau data pengguna.
- Gunakan password admin yang panjang dan berbeda untuk lokal dan produksi.
- Kalau sebuah key pernah terpublikasi, segera ganti. Menghapusnya dari repo saja tidak cukup.
