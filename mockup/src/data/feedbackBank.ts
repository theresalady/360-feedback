/**
 * Fictional written-feedback bank (Bahasa Indonesia) used by the seed
 * generator. Comments are keyed by the competency they talk about so the
 * generated text stays consistent with the ratings each evaluator gave.
 * All people, projects and events are invented.
 */

export interface FeedbackBank {
  strengths: Record<string, string[]>
  improvements: Record<string, string[]>
  additional: string[]
}

export const FEEDBACK_BANK: FeedbackBank = {
  strengths: {
    q3: [
      'Beliau sangat cepat beradaptasi ketika prioritas berubah. Saat jadwal peluncuran dimajukan dua minggu pada bulan September, beliau langsung menyusun ulang rencana kerja tanpa membuat tim panik.',
      'Terbuka terhadap ide baru. Usulan saya untuk mencoba otomasi laporan mingguan langsung diberi ruang uji coba, dan sekarang sudah dipakai oleh seluruh tim.',
      'Tetap tenang dan tangguh saat menghadapi kendala. Ketika vendor utama mundur di tengah proyek, beliau menemukan alternatif dalam tiga hari sehingga target kuartal tetap tercapai.',
      'Selalu mendorong perbaikan berkelanjutan. Retrospektif bulanan yang beliau inisiasi menghasilkan beberapa perubahan proses yang nyata mengurangi pekerjaan ulang.',
    ],
    q4: [
      'Sangat memahami kebutuhan pelanggan internal. Beliau rutin duduk bersama tim pengguna sebelum memutuskan prioritas, sehingga solusi yang kami kerjakan benar-benar terpakai.',
      'Dapat diandalkan ketika ada keluhan pelanggan. Pada kasus eskalasi bulan Oktober, beliau turun langsung menghubungi klien dan masalah selesai dalam satu hari.',
      'Membangun hubungan jangka panjang dengan mitra. Pertemuan triwulanan yang beliau jaga membuat komunikasi dengan unit bisnis lain jauh lebih lancar.',
      'Selalu menanyakan “apa dampaknya bagi pengguna?” di setiap diskusi. Kebiasaan ini membantu tim menolak pekerjaan yang tidak memberi nilai.',
    ],
    q5: [
      'Standar kualitas kerjanya tinggi dan konsisten. Setiap dokumen yang keluar dari tim selalu ditinjau dengan teliti, dan hasil audit internal terakhir tanpa temuan besar.',
      'Perencanaannya rapi. Rencana kerja semester disusun dengan tenggat yang jelas sehingga kami jarang lembur menjelang akhir bulan.',
      'Responsnya cepat. Pertanyaan yang saya kirim hampir selalu dijawab di hari yang sama, termasuk saat beliau sedang dinas luar kota.',
      'Menjaga integritas dalam pekerjaan. Beliau menolak mempercepat proses dengan melewati tahap verifikasi meskipun ada tekanan tenggat.',
    ],
    q6: [
      'Pandai menyinergikan sumber daya lintas tim. Saat tim kami kekurangan orang, beliau mengatur peminjaman dua rekan dari unit lain tanpa mengganggu pekerjaan mereka.',
      'Sangat menghormati setiap anggota tim, termasuk staf junior. Pendapat kami didengarkan dan dipertimbangkan sebelum keputusan diambil.',
      'Membangun kolaborasi yang kuat. Forum koordinasi dua mingguan yang beliau pimpin membuat pekerjaan antar-departemen tidak lagi tumpang tindih.',
      'Mengelola anggaran dengan bijak. Penghematan biaya operasional tahun ini dicapai tanpa mengorbankan kebutuhan penting tim.',
    ],
    q7: [
      'Komunikasinya jelas dan menenangkan. Dalam situasi sulit beliau menyampaikan kabar kurang baik secara terbuka tetapi tetap menghargai perasaan tim.',
      'Pendengar yang baik. Dalam sesi satu-satu, beliau memberi waktu penuh dan tidak memotong pembicaraan, sehingga saya merasa dipahami.',
      'Mampu mengelola emosi dengan matang. Saat rapat memanas dengan unit lain, beliau menjaga diskusi tetap fokus pada masalah, bukan pada orang.',
      'Menciptakan suasana kerja yang inklusif. Anggota baru cepat merasa diterima karena beliau memastikan semua orang mendapat kesempatan berbicara.',
    ],
    q8: [
      'Memberikan arahan yang jelas sekaligus kepercayaan. Saya diberi tanggung jawab memimpin proyek kecil dan dibimbing tanpa diatur terlalu detail.',
      'Peduli pada pengembangan tim. Beliau membantu saya menyusun rencana pengembangan diri dan mengatur kesempatan pelatihan yang relevan.',
      'Menginspirasi lewat contoh. Beliau ikut turun tangan ketika beban kerja memuncak di akhir kuartal, dan itu menaikkan semangat seluruh tim.',
      'Rutin memberi umpan balik yang membangun. Catatan setelah presentasi saya sangat spesifik sehingga mudah ditindaklanjuti.',
    ],
    q9: [
      'Pemahaman bisnisnya kuat. Beliau selalu mengaitkan pekerjaan tim dengan target perusahaan sehingga kami mengerti alasan di balik setiap prioritas.',
      'Keputusannya berbasis data. Sebelum menyetujui inisiatif baru, beliau meminta perhitungan biaya dan manfaat, dan beberapa usulan yang kurang layak berhasil dihentikan lebih awal.',
      'Mampu membaca situasi pasar. Analisis beliau pada rapat perencanaan membantu manajemen mengalihkan anggaran ke program yang hasilnya lebih baik.',
      'Tegas mengambil keputusan sulit. Penghentian proyek yang tidak lagi relevan dilakukan tepat waktu dan sumber dayanya dialihkan ke pekerjaan berdampak lebih besar.',
    ],
  },
  improvements: {
    q3: [
      'Perlu lebih terbuka terhadap cara kerja baru. Beberapa usulan perbaikan proses dari tim tertunda lama karena beliau cenderung bertahan dengan cara lama. Jika lebih cepat mencoba, waktu pengerjaan bisa berkurang.',
      'Perubahan prioritas sering direspons terlambat. Akan membantu bila beliau menyiapkan rencana cadangan sejak awal sehingga tim tidak harus mengejar tenggat secara mendadak.',
      'Saya berharap beliau lebih berani bereksperimen dalam skala kecil. Dengan uji coba terbatas, tim dapat belajar lebih cepat tanpa risiko besar.',
      'Saat menghadapi hambatan, keputusan sering menunggu terlalu lama. Kecepatan beradaptasi yang lebih baik akan membantu tim mencapai target kuartal.',
    ],
    q4: [
      'Perlu lebih sering mendengar langsung dari pelanggan internal. Beberapa keputusan diambil tanpa konfirmasi kebutuhan pengguna sehingga hasilnya harus direvisi.',
      'Tindak lanjut atas keluhan pengguna kadang lambat. Jadwal respons yang lebih jelas akan meningkatkan kepercayaan unit lain terhadap tim kami.',
      'Akan lebih baik jika beliau melibatkan pelanggan sejak tahap perencanaan, bukan hanya saat hasil akhir dipresentasikan.',
      'Hubungan dengan beberapa mitra kerja masih bersifat transaksional. Komunikasi rutin akan membantu mengantisipasi kebutuhan mereka lebih awal.',
    ],
    q5: [
      'Perencanaan perlu lebih matang. Beberapa tenggat ditetapkan tanpa memperhitungkan beban kerja tim, sehingga kualitas hasil menurun di minggu terakhir.',
      'Standar hasil kerja belum selalu konsisten antar-proyek. Daftar periksa mutu yang disepakati bersama akan membantu tim menjaga kualitas.',
      'Respons terhadap permintaan persetujuan kadang memakan waktu beberapa hari. Persetujuan yang lebih cepat akan memperlancar pekerjaan tim.',
      'Tujuan di balik sejumlah tugas belum dijelaskan dengan baik. Jika konteksnya disampaikan sejak awal, tim dapat bekerja lebih tepat sasaran.',
    ],
    q6: [
      'Pembagian beban kerja belum merata. Beberapa anggota tim menangani terlalu banyak tugas sementara yang lain kurang terlibat.',
      'Kolaborasi dengan departemen lain perlu ditingkatkan. Informasi sering terlambat dibagikan sehingga pekerjaan menjadi tumpang tindih.',
      'Pengelolaan sumber daya masih berorientasi jangka pendek. Perencanaan kapasitas enam bulan ke depan akan mengurangi lembur mendadak.',
      'Perlu lebih melibatkan tim dalam keputusan yang berdampak pada mereka. Hal ini akan memperkuat rasa memiliki dan kerja sama.',
    ],
    q7: [
      'Cara menyampaikan kritik perlu diperhalus. Dalam beberapa rapat, teguran disampaikan di depan banyak orang sehingga anggota tim menjadi enggan berpendapat.',
      'Perlu lebih banyak mendengar sebelum memutuskan. Diskusi sering terasa satu arah, padahal tim memiliki informasi lapangan yang penting.',
      'Saat tekanan tinggi, nada komunikasi beliau menjadi tegang. Pengelolaan emosi yang lebih baik akan menjaga suasana kerja tetap sehat.',
      'Informasi penting kadang hanya sampai ke sebagian tim. Komunikasi yang lebih merata akan membuat semua orang merasa dilibatkan.',
    ],
    q8: [
      'Perlu lebih banyak mendelegasikan. Banyak keputusan kecil masih harus menunggu beliau sehingga pekerjaan tim tertahan.',
      'Sesi bimbingan satu-satu jarang terlaksana. Pertemuan rutin bulanan akan membantu pengembangan karier anggota tim.',
      'Arahan sering berubah di tengah pengerjaan. Penetapan prioritas yang lebih jelas di awal kuartal akan membantu tim tetap fokus.',
      'Umpan balik atas kinerja jarang diberikan di luar penilaian resmi. Masukan yang lebih sering akan mempercepat perbaikan tim.',
    ],
    q9: [
      'Perlu memperdalam pemahaman tentang dampak finansial dari keputusan tim. Beberapa inisiatif berjalan tanpa perhitungan biaya dan manfaat yang jelas.',
      'Keputusan kadang terlalu berfokus pada sisi teknis. Mengaitkannya dengan target bisnis akan membantu tim memilih prioritas yang tepat.',
      'Akan bermanfaat jika beliau lebih sering membagikan kondisi bisnis terkini kepada tim, agar kami memahami arah perusahaan.',
      'Pengambilan keputusan di situasi yang belum pasti perlu dipercepat. Menunggu data lengkap membuat beberapa peluang terlewat.',
    ],
  },
  additional: [
    'Secara keseluruhan saya senang bekerja di bawah kepemimpinan beliau dan berharap sesi berbagi pengetahuan dapat diadakan lebih rutin.',
    'Mohon pertimbangkan penambahan anggota tim pada semester depan karena beban kerja meningkat cukup signifikan.',
    'Terima kasih atas dukungan beliau selama masa transisi sistem baru. Pendampingannya sangat membantu.',
    'Saya berharap rapat mingguan bisa dipersingkat dan lebih fokus pada keputusan, bukan sekadar pembaruan status.',
    'Akan sangat membantu bila target tim dibagikan secara tertulis di awal kuartal agar semua orang memiliki acuan yang sama.',
    'Beliau sudah banyak berkembang dibanding periode sebelumnya, terutama dalam cara berkomunikasi dengan tim.',
    'Usul: adakan sesi umpan balik dua arah setiap kuartal, tidak hanya saat penilaian formal.',
    'Kerja sama dengan departemen lain semakin baik sejak forum koordinasi dijalankan. Semoga dapat dipertahankan.',
    'Fleksibilitas pengaturan kerja yang beliau berikan sangat membantu keseimbangan kerja dan kehidupan pribadi tim.',
    'Saya menghargai keterbukaan beliau dalam menerima masukan pada survei periode lalu, dan beberapa di antaranya sudah ditindaklanjuti.',
  ],
}
