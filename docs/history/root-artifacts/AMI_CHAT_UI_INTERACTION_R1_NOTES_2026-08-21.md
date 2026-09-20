# AMI_CHAT_UI_INTERACTION_R1 — Notes

Perubahan utama:
1. Tampilan Chat Dokter Ami ditegaskan tetap tersembunyi saat awal membuka aplikasi Ami.
2. Saat aplikasi Ami dibuka ulang, shell lokal selalu dipulihkan dan shell chat disembunyikan.
3. Chat Dokter Ami hanya muncul setelah tombol **Chat Dokter Ami** ditekan.
4. Header chat Dokter Ami sekarang menampilkan karakter **Fafa** dengan glow.
5. Stage karakter diberi `data-character-draggable="true"` agar ikut mekanisme drag karakter yang sudah ada.
6. Ditambahkan aturan CSS eksplisit untuk `[hidden]` pada Ami shell dan chat shell agar tidak ikut muncul saat scroll pada browser tertentu.
7. Ditambahkan aksen visual khusus persona `ami` pada tombol kirim dan bubble user.
