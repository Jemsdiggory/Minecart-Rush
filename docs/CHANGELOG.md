# Changelog Minecart Rush

## SFX MP3 dan Pilih Level

Branch: `Audio` | Tanggal: 2026-12-03

- Masalah/tujuan: Pastikan SFX MP3 aman dipakai dan level di panel cuma bisa dipilih setelah terbuka.
- Perubahan: Klik UI sekarang lewat `runAction`, BGMenu cuma bunyi di Start, dan progres level tersimpan dengan kartu terkunci serta shortcut 1/2/3.
- Cara uji: Hapus `unlockedLevel_minecart`, cek kartu terkunci, mulai game untuk buka Level 1, selesaikan Level 1 untuk buka Level 2, refresh, lalu pilih Level 2. Cek mute, BGM, dan SFX saat main.

## Lengkapi SFX Sesuai GDD

Branch: `feat/audio-sfx` | Tanggal: 2026-11-24

- Masalah/tujuan: SFX game over, menang, dan tombol belum ada. Status mute juga belum tersimpan.
- Perubahan: Tambah nada game over dan fanfare menang, bunyi klik untuk tombol dan shortcut, simpan status mute, dan pastikan BGM cuma jalan saat main.
- Cara uji: Kalahkan game, menang di Level 3, coba tombol dan shortcut menu, mute lalu refresh, serta cek suara saat pause, menu, dan layar hasil.

## Sistem Pause

Branch: `feat/pause-system` | Tanggal: 2026-11-24

- Masalah/tujuan: Pemain belum bisa menghentikan game sementara dan game tetap berjalan saat tab ditinggal.
- Perubahan: Tambah menu pause, tombol Pause di layar, kontrol P/Esc/Enter/R/Q, dan auto-pause saat pindah tab atau jendela kehilangan fokus.
- Cara uji: Tekan P saat main lalu lanjut dengan P, Esc, atau Enter. Coba ulang level dengan R, kembali ke menu dengan Q, pindah tab 10 detik, dan tap tombol Pause di HP.

## Alur Menu, Level Selesai, Game Over, dan Menang

Branch: `feat/menu-flow` | Tanggal: 2026-11-18

- Masalah/tujuan: Tombol yang digambar belum punya area klik sendiri dan alur antar layar masih loncat otomatis.
- Perubahan: Tombol canvas sekarang bisa diklik atau disentuh, Level Selesai menunggu pilihan, layar hasil menampilkan statistik, dan Menu Utama bisa dibuka dari layar akhir.
- Cara uji: Coba mulai dengan klik/Enter/Spasi, lanjut level, lalu uji ulang level, Menu Utama, klik di luar tombol, dan mute di tiap layar.


## Skor Ulang Level dan Statistik Emas

Branch: `fix/score-retry` | Tanggal: 2026-11-18

- Masalah/tujuan: Skor dari percobaan gagal kebawa saat ulang level dan bikin catatan skor jadi keliru.
- Perubahan: Retry mengembalikan skor dan jumlah emas ke awal level, mulai baru mereset semuanya, dan hasil akhir menampilkan jarak serta emas yang terkumpul.
- Cara uji: Selesaikan Level 1 dengan 150 poin, kumpulkan sampai 240 di Level 2 lalu kalah. Retry harus balik ke 150. Menang lalu mulai lagi; skor dan emas harus mulai dari nol.


## Hitbox Sesuai Posisi Gambar

Branch: `fix/collision-hitbox` | Tanggal: 2026-11-18

- Masalah/tujuan: Hitbox item tadinya bergeser dari gambar, jadi tabrakan terasa telat.
- Perubahan: Hitbox sekarang mengikuti posisi gambar, player dan rintangan diberi padding 6 px, emas tetap full size, dan tombol H menampilkan kotak debug.
- Cara uji: Tekan H saat main untuk cek kotaknya, tabrak batu, lalu coba ambil emas dengan sentuhan tipis.


## Rapikan Kontrol Keyboard

Branch: `fix/input-keyboard` | Tanggal: 2026-11-17

- Masalah/tujuan: Bikin kontrol keyboard tetap konsisten saat Caps Lock aktif, tidak menggeser halaman, dan tidak mengulang pindah jalur saat tombol ditahan.
- Perubahan: A/D/M menerima huruf besar-kecil, tombol panah dan Space menahan scroll, event repeat diabaikan untuk gerak jalur, dan input keyboard/sentuhan memakai fungsi moveLane yang sama.
- Cara uji: Nyalakan Caps Lock lalu tekan A/D; perkecil jendela dan tekan panah; tahan panah kanan; lalu coba sentuh sisi kiri/kanan layar di HP.


## Kecepatan Game Stabil di Semua Refresh Rate

Branch: `feat/fixed-timestep` | Tanggal: 2026-11-17

- Masalah/tujuan: Kecepatan game mengikuti refresh rate layar, jadi gameplay lebih cepat di monitor 120Hz atau 144Hz.
- Perubahan: Update game berjalan tetap 60 tick per detik, delta waktu dibatasi 250 ms, dan timer direset saat mulai level.
- Cara uji: Ukur waktu Level 1 sampai 500 m (sekitar 36 detik), ulangi di layar 120Hz/144Hz bila ada, lalu pindah tab 10 detik dan pastikan game tidak melompat jauh.


## Perbaiki Game Loop dan State

Branch: `fix/game-loop-state` | Tanggal: 2026-11-17

- Masalah/tujuan: Mencegah loop permainan menumpuk setelah mengulang level atau naik level, dan menyatukan pengelolaan state.
- Perubahan: Mengganti string state dengan konstanta `STATE` dan transisi melalui `setState()`. Game loop dimulai sekali di akhir file dan terus menjadwalkan frame tanpa bergantung pada state.
- Cara uji: Main Level 1, sengaja kalah, lalu ulang level tiga kali. Pastikan kecepatan rel dan rintangan tetap sama. Naik ke Level 2 dan pastikan kecepatannya sesuai konfigurasi serta tidak berlipat.
