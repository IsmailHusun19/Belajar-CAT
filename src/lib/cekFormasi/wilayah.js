/**
 * Deteksi provinsi & kabupaten/kota dari teks lokasi formasi SSCASN.
 */

export const UNKNOWN_PROVINSI = 'Tidak terdeteksi (pusat/lainnya)'

const WILAYAH = {
  Aceh: 'Simeulue|Aceh Singkil|Aceh Selatan|Aceh Tenggara|Aceh Timur|Aceh Tengah|Aceh Barat|Aceh Besar|Pidie|Bireuen|Aceh Utara|Aceh Barat Daya|Gayo Lues|Aceh Tamiang|Nagan Raya|Aceh Jaya|Bener Meriah|Pidie Jaya|Banda Aceh|Sabang|Langsa|Lhokseumawe|Subulussalam',
  'Sumatera Utara': 'Nias|Mandailing Natal|Tapanuli Selatan|Tapanuli Tengah|Tapanuli Utara|Toba|Labuhanbatu|Asahan|Simalungun|Dairi|Karo|Deli Serdang|Langkat|Nias Selatan|Humbang Hasundutan|Pakpak Bharat|Samosir|Serdang Bedagai|Batu Bara|Padang Lawas Utara|Padang Lawas|Labuhanbatu Selatan|Labuhanbatu Utara|Nias Utara|Nias Barat|Sibolga|Tanjungbalai|Pematangsiantar|Tebing Tinggi|Medan|Binjai|Padangsidimpuan|Gunungsitoli',
  'Sumatera Barat': 'Kepulauan Mentawai|Pesisir Selatan|Solok|Sijunjung|Tanah Datar|Padang Pariaman|Agam|Lima Puluh Kota|Pasaman|Solok Selatan|Dharmasraya|Pasaman Barat|Padang|Sawahlunto|Padang Panjang|Bukittinggi|Payakumbuh|Pariaman',
  Riau: 'Kuantan Singingi|Indragiri Hulu|Indragiri Hilir|Pelalawan|Siak|Kampar|Rokan Hulu|Bengkalis|Rokan Hilir|Kepulauan Meranti|Pekanbaru|Dumai',
  Jambi: 'Kerinci|Merangin|Sarolangun|Batang Hari|Muaro Jambi|Tanjung Jabung Timur|Tanjung Jabung Barat|Tebo|Bungo|Jambi|Sungai Penuh',
  'Sumatera Selatan': 'Ogan Komering Ulu|Ogan Komering Ilir|Muara Enim|Lahat|Musi Rawas|Musi Banyuasin|Banyuasin|Ogan Komering Ulu Selatan|Ogan Komering Ulu Timur|Ogan Ilir|Empat Lawang|Penukal Abab Lematang Ilir|Musi Rawas Utara|Palembang|Prabumulih|Pagar Alam|Lubuklinggau',
  Bengkulu: 'Bengkulu Selatan|Rejang Lebong|Bengkulu Utara|Kaur|Seluma|Mukomuko|Lebong|Kepahiang|Bengkulu Tengah|Bengkulu',
  Lampung: 'Lampung Barat|Tanggamus|Lampung Selatan|Lampung Timur|Lampung Tengah|Lampung Utara|Way Kanan|Tulang Bawang|Pesawaran|Pringsewu|Mesuji|Tulang Bawang Barat|Pesisir Barat|Bandar Lampung|Metro',
  'Kepulauan Bangka Belitung': 'Bangka|Belitung|Bangka Barat|Bangka Tengah|Bangka Selatan|Belitung Timur|Pangkalpinang',
  'Kepulauan Riau': 'Karimun|Bintan|Natuna|Lingga|Kepulauan Anambas|Batam|Tanjungpinang',
  'DKI Jakarta': 'Kepulauan Seribu|Jakarta Selatan|Jakarta Timur|Jakarta Pusat|Jakarta Barat|Jakarta Utara',
  'Jawa Barat': 'Bogor|Sukabumi|Cianjur|Bandung|Garut|Tasikmalaya|Ciamis|Kuningan|Cirebon|Majalengka|Sumedang|Indramayu|Subang|Purwakarta|Karawang|Bekasi|Bandung Barat|Pangandaran|Depok|Cimahi',
  'Jawa Tengah': 'Cilacap|Banyumas|Purbalingga|Banjarnegara|Kebumen|Purworejo|Wonosobo|Magelang|Boyolali|Klaten|Sukoharjo|Wonogiri|Karanganyar|Sragen|Grobogan|Blora|Rembang|Pati|Kudus|Jepara|Demak|Semarang|Temanggung|Kendal|Batang|Pekalongan|Pemalang|Tegal|Brebes|Surakarta|Salatiga',
  'DI Yogyakarta': 'Kulon Progo|Bantul|Gunungkidul|Sleman|Yogyakarta',
  'Jawa Timur': 'Pacitan|Ponorogo|Trenggalek|Tulungagung|Blitar|Kediri|Malang|Lumajang|Jember|Banyuwangi|Bondowoso|Situbondo|Probolinggo|Pasuruan|Sidoarjo|Mojokerto|Jombang|Nganjuk|Madiun|Magetan|Ngawi|Bojonegoro|Tuban|Lamongan|Gresik|Bangkalan|Sampang|Pamekasan|Sumenep|Surabaya',
  Banten: 'Pandeglang|Lebak|Tangerang|Serang|Cilegon|Tangerang Selatan',
  Bali: 'Jembrana|Tabanan|Badung|Gianyar|Klungkung|Bangli|Karangasem|Buleleng|Denpasar',
  'Nusa Tenggara Barat': 'Lombok Barat|Lombok Tengah|Lombok Timur|Sumbawa|Dompu|Bima|Sumbawa Barat|Lombok Utara|Mataram',
  'Nusa Tenggara Timur': 'Sumba Barat|Sumba Timur|Kupang|Timor Tengah Selatan|Timor Tengah Utara|Belu|Alor|Lembata|Flores Timur|Sikka|Ende|Ngada|Manggarai|Rote Ndao|Manggarai Barat|Sumba Tengah|Sumba Barat Daya|Nagekeo|Manggarai Timur|Sabu Raijua|Malaka',
  'Kalimantan Barat': 'Sambas|Bengkayang|Landak|Mempawah|Sanggau|Ketapang|Sintang|Kapuas Hulu|Sekadau|Melawi|Kayong Utara|Kubu Raya|Pontianak|Singkawang',
  'Kalimantan Tengah': 'Kotawaringin Barat|Kotawaringin Timur|Kapuas|Barito Selatan|Barito Utara|Sukamara|Lamandau|Seruyan|Katingan|Pulang Pisau|Gunung Mas|Barito Timur|Murung Raya|Palangka Raya',
  'Kalimantan Selatan': 'Tanah Laut|Kotabaru|Banjar|Barito Kuala|Tapin|Hulu Sungai Selatan|Hulu Sungai Tengah|Hulu Sungai Utara|Tabalong|Tanah Bumbu|Balangan|Banjarmasin|Banjarbaru',
  'Kalimantan Timur': 'Paser|Kutai Barat|Kutai Kartanegara|Kutai Timur|Berau|Penajam Paser Utara|Mahakam Ulu|Balikpapan|Samarinda|Bontang',
  'Kalimantan Utara': 'Malinau|Bulungan|Tana Tidung|Nunukan|Tarakan',
  'Sulawesi Utara': 'Bolaang Mongondow|Minahasa|Kepulauan Sangihe|Kepulauan Talaud|Minahasa Selatan|Minahasa Utara|Bolaang Mongondow Utara|Siau Tagulandang Biaro|Minahasa Tenggara|Bolaang Mongondow Selatan|Bolaang Mongondow Timur|Manado|Bitung|Tomohon|Kotamobagu',
  'Sulawesi Tengah': 'Banggai Kepulauan|Banggai|Morowali|Poso|Donggala|Tolitoli|Buol|Parigi Moutong|Tojo Una Una|Sigi|Banggai Laut|Morowali Utara|Palu',
  'Sulawesi Selatan': 'Kepulauan Selayar|Bulukumba|Bantaeng|Jeneponto|Takalar|Gowa|Sinjai|Maros|Pangkajene dan Kepulauan|Barru|Bone|Soppeng|Wajo|Sidenreng Rappang|Pinrang|Enrekang|Luwu|Tana Toraja|Luwu Utara|Luwu Timur|Toraja Utara|Makassar|Parepare|Palopo',
  'Sulawesi Tenggara': 'Buton|Muna|Konawe|Kolaka|Konawe Selatan|Bombana|Wakatobi|Kolaka Utara|Buton Utara|Konawe Utara|Kolaka Timur|Konawe Kepulauan|Muna Barat|Buton Tengah|Buton Selatan|Kendari|Baubau',
  Gorontalo: 'Boalemo|Gorontalo|Pohuwato|Bone Bolango|Gorontalo Utara',
  'Sulawesi Barat': 'Majene|Polewali Mandar|Mamasa|Mamuju|Pasangkayu|Mamuju Tengah',
  Maluku: 'Kepulauan Tanimbar|Maluku Tenggara|Maluku Tengah|Buru|Kepulauan Aru|Seram Bagian Barat|Seram Bagian Timur|Maluku Barat Daya|Buru Selatan|Ambon|Tual',
  'Maluku Utara': 'Halmahera Barat|Halmahera Tengah|Kepulauan Sula|Halmahera Selatan|Halmahera Utara|Halmahera Timur|Pulau Morotai|Pulau Taliabu|Ternate|Tidore Kepulauan',
  Papua: 'Jayapura|Kepulauan Yapen|Biak Numfor|Sarmi|Keerom|Waropen|Supiori|Mamberamo Raya',
  'Papua Barat': 'Fakfak|Kaimana|Teluk Wondama|Teluk Bintuni|Manokwari|Manokwari Selatan|Pegunungan Arfak',
  'Papua Barat Daya': 'Sorong|Sorong Selatan|Raja Ampat|Tambrauw|Maybrat',
  'Papua Selatan': 'Merauke|Boven Digoel|Mappi|Asmat',
  'Papua Tengah': 'Nabire|Puncak Jaya|Paniai|Mimika|Puncak|Dogiyai|Intan Jaya|Deiyai',
  'Papua Pegunungan': 'Jayawijaya|Pegunungan Bintang|Yahukimo|Tolikara|Mamberamo Tengah|Yalimo|Lanny Jaya|Nduga',
}

const PROV_ALIAS = {
  Aceh: ['NAD', 'NANGGROE ACEH DARUSSALAM'],
  'Sumatera Utara': ['SUMUT', 'SUMATRA UTARA'],
  'Sumatera Barat': ['SUMBAR', 'SUMATRA BARAT'],
  'Sumatera Selatan': ['SUMSEL', 'SUMATRA SELATAN'],
  'Kepulauan Bangka Belitung': ['BANGKA BELITUNG', 'BABEL'],
  'Kepulauan Riau': ['KEPRI'],
  'DKI Jakarta': ['DKI JAKARTA', 'DKI', 'JAKARTA', 'DAERAH KHUSUS JAKARTA', 'DAERAH KHUSUS IBUKOTA JAKARTA'],
  'Jawa Barat': ['JABAR'],
  'Jawa Tengah': ['JATENG'],
  'DI Yogyakarta': ['DIY', 'DAERAH ISTIMEWA YOGYAKARTA', 'D.I. YOGYAKARTA', 'DI YOGYAKARTA', 'JOGJAKARTA', 'JOGJA'],
  'Jawa Timur': ['JATIM', 'MADURA'],
  'Nusa Tenggara Barat': ['NTB'],
  'Nusa Tenggara Timur': ['NTT'],
  'Kalimantan Barat': ['KALBAR'],
  'Kalimantan Tengah': ['KALTENG'],
  'Kalimantan Selatan': ['KALSEL'],
  'Kalimantan Timur': ['KALTIM', 'IKN', 'IBU KOTA NUSANTARA'],
  'Kalimantan Utara': ['KALTARA'],
  'Sulawesi Utara': ['SULUT'],
  'Sulawesi Tengah': ['SULTENG'],
  'Sulawesi Selatan': ['SULSEL'],
  'Sulawesi Tenggara': ['SULTRA'],
  'Sulawesi Barat': ['SULBAR'],
  'Maluku Utara': ['MALUT'],
  'Papua Barat': ['PABAR'],
}

const KAB_ALIAS = {
  PALANGKARAYA: 'Palangka Raya',
  'PANGKAL PINANG': 'Pangkalpinang',
  'BAU BAU': 'Baubau',
  'PARE PARE': 'Parepare',
  'TANJUNG PINANG': 'Tanjungpinang',
  'TANJUNG BALAI': 'Tanjungbalai',
  'PADANG SIDEMPUAN': 'Padangsidimpuan',
  PADANGSIDEMPUAN: 'Padangsidimpuan',
  'PADANG SIDIMPUAN': 'Padangsidimpuan',
  'LUBUK LINGGAU': 'Lubuklinggau',
  PAGARALAM: 'Pagar Alam',
  'BANJAR BARU': 'Banjarbaru',
  'FAK FAK': 'Fakfak',
  'TOLI TOLI': 'Tolitoli',
  SANGIHE: 'Kepulauan Sangihe',
  TALAUD: 'Kepulauan Talaud',
  SITARO: 'Siau Tagulandang Biaro',
  'LABUHAN BATU': 'Labuhanbatu',
  'LABUHAN BATU SELATAN': 'Labuhanbatu Selatan',
  'LABUHAN BATU UTARA': 'Labuhanbatu Utara',
  TEBINGTINGGI: 'Tebing Tinggi',
  'PEMATANG SIANTAR': 'Pematangsiantar',
  'GUNUNG SITOLI': 'Gunungsitoli',
  'BUKIT TINGGI': 'Bukittinggi',
  'SAWAH LUNTO': 'Sawahlunto',
  'MUKO MUKO': 'Mukomuko',
  'BANYU ASIN': 'Banyuasin',
  PANGKEP: 'Pangkajene dan Kepulauan',
  SIDRAP: 'Sidenreng Rappang',
  'MALUKU TENGGARA BARAT': 'Kepulauan Tanimbar',
  'MAMUJU UTARA': 'Pasangkayu',
  'TOBA SAMOSIR': 'Toba',
  'GUNUNG KIDUL': 'Gunungkidul',
  MENTAWAI: 'Kepulauan Mentawai',
  SELAYAR: 'Kepulauan Selayar',
  MOROTAI: 'Pulau Morotai',
  TALIABU: 'Pulau Taliabu',
  TIDORE: 'Tidore Kepulauan',
  PENAJAM: 'Penajam Paser Utara',
  'KUTAI KERTANEGARA': 'Kutai Kartanegara',
  SOLO: 'Surakarta',
  'KOTA BANJAR': 'Banjar|Jawa Barat',
  'KOTA BATU': 'Batu|Jawa Timur',
}

const PLACE_TO_KAB = {
  TAKENGON: 'Aceh Tengah', MEULABOH: 'Aceh Barat', LHOKSUKON: 'Aceh Utara', SIGLI: 'Pidie', BLANGPIDIE: 'Aceh Barat Daya',
  TAPAKTUAN: 'Aceh Selatan', KUTACANE: 'Aceh Tenggara', 'KUALA SIMPANG': 'Aceh Tamiang', CALANG: 'Aceh Jaya',
  SINGKIL: 'Aceh Singkil', JANTHO: 'Aceh Besar', BLANGKEJEREN: 'Gayo Lues', LAMPULO: 'Banda Aceh',
  BALIGE: 'Toba', SIDIKALANG: 'Dairi', KABANJAHE: 'Karo', STABAT: 'Langkat', 'LUBUK PAKAM': 'Deli Serdang',
  KISARAN: 'Asahan', 'RANTAU PRAPAT': 'Labuhanbatu', RANTAUPRAPAT: 'Labuhanbatu', TARUTUNG: 'Tapanuli Utara',
  PANYABUNGAN: 'Mandailing Natal', SIPIROK: 'Tapanuli Selatan', BELAWAN: 'Medan',
  'LUBUK SIKAPING': 'Pasaman', BATUSANGKAR: 'Tanah Datar', BUNGUS: 'Padang', SIBERUT: 'Kepulauan Mentawai',
  BANGKINANG: 'Kampar', 'PASIR PENGARAIAN': 'Rokan Hulu', TEMBILAHAN: 'Indragiri Hilir', RENGAT: 'Indragiri Hulu',
  'TALUK KUANTAN': 'Kuantan Singingi', 'BAGAN SIAPIAPI': 'Rokan Hilir', 'SELAT PANJANG': 'Kepulauan Meranti',
  'TANJUNG BALAI KARIMUN': 'Karimun', RANAI: 'Natuna', 'MUARA BUNGO': 'Bungo', 'MUARA BULIAN': 'Batang Hari',
  BANGKO: 'Merangin', 'KUALA TUNGKAL': 'Tanjung Jabung Barat', SENGETI: 'Muaro Jambi',
  BATURAJA: 'Ogan Komering Ulu', KAYUAGUNG: 'Ogan Komering Ilir', 'KAYU AGUNG': 'Ogan Komering Ilir',
  SEKAYU: 'Musi Banyuasin', 'PANGKALAN BALAI': 'Banyuasin', INDRALAYA: 'Ogan Ilir', 'ARGA MAKMUR': 'Bengkulu Utara',
  CURUP: 'Rejang Lebong', MANNA: 'Bengkulu Selatan', KETAHUN: 'Bengkulu Utara', KALIANDA: 'Lampung Selatan',
  'GUNUNG SUGIH': 'Lampung Tengah', KOTABUMI: 'Lampung Utara', LIWA: 'Lampung Barat', 'KOTA AGUNG': 'Tanggamus',
  MENGGALA: 'Tulang Bawang', SUNGAILIAT: 'Bangka', TANJUNGPANDAN: 'Belitung', 'TANJUNG PANDAN': 'Belitung',
  PURWOKERTO: 'Banyumas', UNGARAN: 'Semarang', MUNGKID: 'Magelang', SLAWI: 'Tegal', KAJEN: 'Pekalongan',
  KARIMUNJAWA: 'Jepara', 'KARIMUN JAWA': 'Jepara', CIBINONG: 'Bogor', CIKARANG: 'Bekasi', SOREANG: 'Bandung',
  JATINANGOR: 'Sumedang', LEMBANG: 'Bandung Barat', PALABUHANRATU: 'Sukabumi', 'PELABUHAN RATU': 'Sukabumi',
  KEJAWANAN: 'Cirebon', SERPONG: 'Tangerang Selatan', CIPUTAT: 'Tangerang Selatan', TIGARAKSA: 'Tangerang',
  RANGKASBITUNG: 'Lebak', KARANGANTU: 'Serang', 'MUARA BARU': 'Jakarta Utara', 'NIZAM ZACHMAN': 'Jakarta Utara',
  WATES: 'Kulon Progo', WONOSARI: 'Gunungkidul', KEPANJEN: 'Malang', LAWANG: 'Malang', SINGOSARI: 'Malang',
  BANGIL: 'Pasuruan', GRATI: 'Pasuruan', KRAKSAAN: 'Probolinggo', CARUBAN: 'Madiun', BRONDONG: 'Lamongan',
  PRIGI: 'Trenggalek', SINGARAJA: 'Buleleng', PENGAMBENGAN: 'Jembrana',
  MAUMERE: 'Sikka', 'LABUAN BAJO': 'Manggarai Barat', WAINGAPU: 'Sumba Timur', KEFAMENANU: 'Timor Tengah Utara',
  ATAMBUA: 'Belu', RUTENG: 'Manggarai', BAJAWA: 'Ngada', LARANTUKA: 'Flores Timur', SELONG: 'Lombok Timur',
  PRAYA: 'Lombok Tengah', 'SUMBAWA BESAR': 'Sumbawa',
  SANGATTA: 'Kutai Timur', TENGGARONG: 'Kutai Kartanegara', 'TANJUNG REDEB': 'Berau', 'TANJUNG SELOR': 'Bulungan',
  'MUARA TEWEH': 'Barito Utara', SAMPIT: 'Kotawaringin Timur', 'PANGKALAN BUN': 'Kotawaringin Barat',
  'KUALA KAPUAS': 'Kapuas', BARABAI: 'Hulu Sungai Tengah', AMUNTAI: 'Hulu Sungai Utara', KANDANGAN: 'Hulu Sungai Selatan',
  PELAIHARI: 'Tanah Laut', BATULICIN: 'Tanah Bumbu', PUTUSSIBAU: 'Kapuas Hulu', PEMANGKAT: 'Sambas',
  'TELUK BATANG': 'Kayong Utara',
  WATAMPONE: 'Bone', SENGKANG: 'Wajo', MAKALE: 'Tana Toraja', RANTEPAO: 'Toraja Utara', TORAJA: 'Tana Toraja',
  WATANSOPPENG: 'Soppeng', SUNGGUMINASA: 'Gowa', MASAMBA: 'Luwu Utara', MALILI: 'Luwu Timur', SOROWAKO: 'Luwu Timur',
  UNTIA: 'Makassar', LUWUK: 'Banggai', AMPANA: 'Tojo Una Una', KOLONODALE: 'Morowali Utara', BUNGKU: 'Morowali',
  LIMBOTO: 'Gorontalo', MARISA: 'Pohuwato', KWANDANG: 'Gorontalo Utara', TONDANO: 'Minahasa',
  AIRMADIDI: 'Minahasa Utara', AMURANG: 'Minahasa Selatan', TAHUNA: 'Kepulauan Sangihe', DAGHO: 'Kepulauan Sangihe',
  MELONGUANE: 'Kepulauan Talaud', RAHA: 'Muna', UNAAHA: 'Konawe', ANDOOLO: 'Konawe Selatan', 'WANGI WANGI': 'Wakatobi',
  RUMBIA: 'Bombana',
  MASOHI: 'Maluku Tengah', SAUMLAKI: 'Kepulauan Tanimbar', DOBO: 'Kepulauan Aru', LANGGUR: 'Maluku Tenggara',
  NAMLEA: 'Buru', PIRU: 'Seram Bagian Barat', BULA: 'Seram Bagian Timur', SOFIFI: 'Tidore Kepulauan',
  LABUHA: 'Halmahera Selatan', TOBELO: 'Halmahera Utara', JAILOLO: 'Halmahera Barat', WEDA: 'Halmahera Tengah',
  SANANA: 'Kepulauan Sula', BOBONG: 'Pulau Taliabu', SENTANI: 'Jayapura', ABEPURA: 'Jayapura', WAMENA: 'Jayawijaya',
  SERUI: 'Kepulauan Yapen', BIAK: 'Biak Numfor', ENAROTALI: 'Paniai', TIMIKA: 'Mimika', BINTUNI: 'Teluk Bintuni',
  WASIOR: 'Teluk Wondama', AIMAS: 'Sorong', WAISAI: 'Raja Ampat', TEMINABUAN: 'Sorong Selatan',
  'TANAH MERAH': 'Boven Digoel', AGATS: 'Asmat',
  KALIDERES: 'Jakarta Barat', KEMBANGAN: 'Jakarta Barat', CENGKARENG: 'Jakarta Barat', 'TAMAN SARI': 'Jakarta Barat',
  'SAWAH BESAR': 'Jakarta Pusat', 'CEMPAKA PUTIH': 'Jakarta Pusat', KEMAYORAN: 'Jakarta Pusat',
  'TANAH ABANG': 'Jakarta Pusat', 'JOHAR BARU': 'Jakarta Pusat', KOJA: 'Jakarta Utara', 'TANJUNG PRIOK': 'Jakarta Utara',
  CILINCING: 'Jakarta Utara', PADEMANGAN: 'Jakarta Utara', 'KEBAYORAN LAMA': 'Jakarta Selatan',
  'KEBAYORAN BARU': 'Jakarta Selatan', 'MAMPANG PRAPATAN': 'Jakarta Selatan', PESANGGRAHAN: 'Jakarta Selatan',
  'PASAR MINGGU': 'Jakarta Selatan', TEBET: 'Jakarta Selatan', JAGAKARSA: 'Jakarta Selatan',
  'KRAMAT JATI': 'Jakarta Timur', CIPAYUNG: 'Jakarta Timur', CIRACAS: 'Jakarta Timur', MATRAMAN: 'Jakarta Timur',
  'PASAR REBO': 'Jakarta Timur', 'BUDHI ASIH': 'Jakarta Timur',
  BEDAS: 'Bandung', MAJALAYA: 'Bandung', CICALENGKA: 'Bandung', CILILIN: 'Bandung', CIKALONGWETAN: 'Bandung Barat',
  CIBABAT: 'Cimahi', MALANGBONG: 'Garut', CIMACAN: 'Cianjur', PAGELARAN: 'Cianjur', SINDANGBARANG: 'Cianjur',
  'JAMPANG KULON': 'Sukabumi', SAGARANTEN: 'Sukabumi', RENGASDENGKLOK: 'Karawang', JATISAMPURNA: 'Bekasi',
  'TELUK PUCUNG': 'Bekasi', 'BANTAR GEBANG': 'Bekasi', PONDOKGEDE: 'Bekasi', 'PONDOK GEDE': 'Bekasi',
  CABANGBUNGIN: 'Bekasi', LEUWILIANG: 'Bogor', CIAWI: 'Bogor', TALAGA: 'Majalengka', CIDERES: 'Majalengka',
  WALED: 'Cirebon', ARJAWINANGUN: 'Cirebon', KAWALI: 'Ciamis', CILOGRANG: 'Lebak', MALINGPING: 'Lebak',
  PAKUHAJI: 'Tangerang', BALARAJA: 'Tangerang', 'PONDOK AREN': 'Tangerang Selatan',
  MIJEN: 'Semarang', GUBUG: 'Grobogan', TANGEN: 'Sragen', PREMBUN: 'Kebumen', BUMIAYU: 'Brebes', LIMPUNG: 'Batang',
  RANDUBLATUNG: 'Blora', CEPU: 'Blora', SURADADI: 'Tegal', MAJENANG: 'Cilacap', AJIBARANG: 'Banyumas',
  'CANDI UMBUL': 'Magelang', SIMO: 'Boyolali', SAPTOSARI: 'Gunungkidul',
  CAMPURDARAT: 'Tulungagung', PLOSO: 'Jombang', NGIMBANG: 'Lamongan', WLINGI: 'Blitar', NGANTANG: 'Malang',
  GAMBIRAN: 'Kediri', PANGGUL: 'Trenggalek', TONGAS: 'Probolinggo', DUNGUS: 'Madiun', PADANGAN: 'Bojonegoro',
  KEPOHBARU: 'Bojonegoro', GENENG: 'Ngawi', BAWEAN: 'Gresik', KANGEAN: 'Sumenep', BLAMBANGAN: 'Banyuwangi',
  GENTENG: 'Banyuwangi', 'NUSA PENIDA': 'Klungkung', WANGAYA: 'Denpasar', NARMADA: 'Lombok Barat', MANGGELEWA: 'Dompu',
  BORONG: 'Manggarai Timur', 'REDA BOLO': 'Sumba Barat Daya', WAIBAKUL: 'Sumba Tengah', LEWOLEBA: 'Lembata',
  NAIBONAT: 'Kupang',
  PARAPAT: 'Simalungun', PORSEA: 'Toba', 'KOTA PINANG': 'Labuhanbatu Selatan', 'AEK KANOPAN': 'Labuhanbatu Utara',
  'GUNUNG TUA': 'Padang Lawas Utara', SIBUHUAN: 'Padang Lawas', 'TANJUNG PURA': 'Langkat', PEUREULAK: 'Aceh Timur',
  BEUREUNEUN: 'Pidie', 'LUBUK BASUNG': 'Agam', PAINAN: 'Pesisir Selatan', TAPAN: 'Pesisir Selatan',
  'TUANKU RAO': 'Pasaman', MINAS: 'Siak', MANDAU: 'Bengkalis', 'TELUK KUANTAN': 'Kuantan Singingi',
  TAREMPA: 'Kepulauan Anambas', JEMAJA: 'Kepulauan Anambas', 'MUARA DUA': 'Ogan Komering Ulu Selatan',
  'TALANG UBI': 'Penukal Abab Lematang Ilir', GELUMBANG: 'Muara Enim', KRUI: 'Pesisir Barat',
  'SEI GELAM': 'Muaro Jambi', 'SUNGAI GELAM': 'Muaro Jambi',
  SANGKULIRANG: 'Kutai Timur', TALISAYAN: 'Berau', HANAU: 'Seruyan', 'PURUK CAHU': 'Murung Raya',
  'KUALA KURUN': 'Gunung Mas', KASONGAN: 'Katingan', SENGAYAM: 'Kotabaru', RANTAU: 'Tapin', SEMITAU: 'Kapuas Hulu',
  BADAU: 'Kapuas Hulu', SERAWAI: 'Sintang', 'TELUK KERAMAT': 'Sambas',
  PONGTIKU: 'Tana Toraja', SIWA: 'Wajo', WONOMULYO: 'Polewali Mandar', SALAKAN: 'Banggai Kepulauan',
  WAKAI: 'Tojo Una Una', MOUTONG: 'Parigi Moutong', BOLIYOHUTO: 'Gorontalo', TOMBULILATO: 'Bone Bolango',
  MABA: 'Halmahera Timur', TIAKUR: 'Maluku Barat Daya', 'KEI BESAR': 'Maluku Tenggara',
  TIOM: 'Lanny Jaya', DEKAI: 'Yahukimo', ILAGA: 'Puncak', MULIA: 'Puncak Jaya', OKSIBIL: 'Pegunungan Bintang',
  KARUBAGA: 'Tolikara', WAGHETE: 'Deiyai', 'MEMBERAMO TENGAH': 'Mamberamo Tengah', 'MUARA TAMI': 'Jayapura',
}

const PLACE_TO_PROV = {
  'TESSO NILO': 'Riau', 'BUKIT TIGAPULUH': 'Riau', 'BUKIT TIGA PULUH': 'Riau', ZAMRUD: 'Riau',
  'GUNUNG LEUSER': 'Aceh', 'BATANG GADIS': 'Sumatera Utara', 'KERINCI SEBLAT': 'Jambi', 'BUKIT DUABELAS': 'Jambi',
  'BUKIT DUA BELAS': 'Jambi', 'BERBAK SEMBILANG': 'Jambi', SEMBILANG: 'Sumatera Selatan',
  'BUKIT BARISAN SELATAN': 'Lampung', 'WAY KAMBAS': 'Lampung', 'WAY SEPUTIH': 'Lampung', 'WAY SEKAMPUNG': 'Lampung',
  'GUNUNG MARAS': 'Kepulauan Bangka Belitung', 'UJUNG KULON': 'Banten', 'GUNUNG GEDE PANGRANGO': 'Jawa Barat',
  'GUNUNG HALIMUN SALAK': 'Jawa Barat', 'GUNUNG CIREMAI': 'Jawa Barat', CITARUM: 'Jawa Barat',
  'GUNUNG MERBABU': 'Jawa Tengah', 'GUNUNG MERAPI': 'DI Yogyakarta', 'BROMO TENGGER SEMERU': 'Jawa Timur',
  BALURAN: 'Jawa Timur', 'ALAS PURWO': 'Jawa Timur', 'MERU BETIRI': 'Jawa Timur', BRANTAS: 'Jawa Timur',
  'BALI BARAT': 'Bali', 'GUNUNG RINJANI': 'Nusa Tenggara Barat', 'GUNUNG TAMBORA': 'Nusa Tenggara Barat',
  KOMODO: 'Nusa Tenggara Timur', KELIMUTU: 'Nusa Tenggara Timur', 'MANUPEU TANAH DARU': 'Nusa Tenggara Timur',
  'LAIWANGI WANGGAMETI': 'Nusa Tenggara Timur', MATALAWA: 'Nusa Tenggara Timur', 'BENAIN NOELMINA': 'Nusa Tenggara Timur',
  'GUNUNG PALUNG': 'Kalimantan Barat', 'BETUNG KERIHUN': 'Kalimantan Barat', 'DANAU SENTARUM': 'Kalimantan Barat',
  'BUKIT BAKA BUKIT RAYA': 'Kalimantan Barat',
  'TANJUNG PUTING': 'Kalimantan Tengah', SEBANGAU: 'Kalimantan Tengah', KAHAYAN: 'Kalimantan Tengah',
  'KAYAN MENTARANG': 'Kalimantan Utara', 'TAMAN NASIONAL KUTAI': 'Kalimantan Timur', MAHAKAM: 'Kalimantan Timur',
  BUNAKEN: 'Sulawesi Utara', 'BOGANI NANI WARTABONE': 'Sulawesi Utara',
  'LORE LINDU': 'Sulawesi Tengah', 'BANTIMURUNG BULUSARAUNG': 'Sulawesi Selatan', 'TAKA BONERATE': 'Sulawesi Selatan',
  JENEBERANG: 'Sulawesi Selatan', 'RAWA AOPA WATUMOHAI': 'Sulawesi Tenggara', 'RAWA AOPA': 'Sulawesi Tenggara',
  MANUSELA: 'Maluku', 'AKETAJAWE LOLOBATA': 'Maluku Utara', 'TELUK CENDERAWASIH': 'Papua Barat',
  LORENTZ: 'Papua Tengah', WASUR: 'Papua Selatan', MAMBERAMO: 'Papua',
  MUSI: 'Sumatera Selatan', 'PEMALI JRATUN': 'Jawa Tengah', 'SUNGAI BARITO': 'Kalimantan Selatan',
  BATANGHARI: 'Jambi', 'ASAHAN BARUMUN': 'Sumatera Utara', 'WAMPU SEI ULAR': 'Sumatera Utara',
  'INDRAGIRI ROKAN': 'Riau', 'AGAM KUANTAN': 'Sumatera Barat', 'CITARUM CILIWUNG': 'Jawa Barat',
  'CIMANUK CITANDUY': 'Jawa Barat', 'SERAYU OPAK PROGO': 'DI Yogyakarta',
  'UNDA ANYAR': 'Bali', 'DODOKAN MOYOSARI': 'Nusa Tenggara Barat',
  'MAHAKAM BERAU': 'Kalimantan Timur', 'PALU POSO': 'Sulawesi Tengah',
  'JENEBERANG SADDANG': 'Sulawesi Selatan', SAMPARA: 'Sulawesi Tenggara',
  'WAE APU BATU MERAH': 'Maluku', 'AKE MALAMO': 'Maluku Utara', 'REMU RANSIKI': 'Papua Barat', MEMBERAMO: 'Papua',
}

const PREFIX =
  /(?:^|[^A-Z])(KAB\.?|KABUPATEN|KOTA ADMINISTRASI|KOTA|PROVINSI|PROV\.?|POLDA|POLRES|POLRESTA|KEJATI|KEJARI|KEJAKSAAN TINGGI|KEJAKSAAN NEGERI|KANWIL|KANTOR WILAYAH)\s*$/
const PROV_LEVEL_PREFIX = /^(PROVINSI|PROV\.?|POLDA|KEJATI|KEJAKSAAN TINGGI|KANWIL|KANTOR WILAYAH)$/

const up = (s) => s.toUpperCase()

const INDEX = new Map()
const kabToProv = new Map()
for (const [prov, list] of Object.entries(WILAYAH)) {
  for (const kab of list.split('|')) {
    INDEX.set(up(kab), { prov, kab })
    kabToProv.set(kab, prov)
  }
}
for (const prov of Object.keys(WILAYAH)) {
  if (!INDEX.has(up(prov))) INDEX.set(up(prov), { prov, kab: null })
  for (const a of PROV_ALIAS[prov] ?? []) if (!INDEX.has(a)) INDEX.set(a, { prov, kab: null })
}
for (const [alias, target] of Object.entries(KAB_ALIAS)) {
  const [kab, prov] = target.split('|')
  INDEX.set(alias, { prov: prov ?? kabToProv.get(kab), kab })
}
for (const [place, kab] of Object.entries(PLACE_TO_KAB)) {
  if (!INDEX.has(place)) INDEX.set(place, { prov: kabToProv.get(kab), kab })
}
for (const [place, prov] of Object.entries(PLACE_TO_PROV)) {
  if (!INDEX.has(place)) INDEX.set(place, { prov, kab: null })
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const MATCHER = new RegExp(
  `(?<![A-Z0-9])(${[...INDEX.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|')})(?![A-Z0-9])`,
  'g',
)

export const PROVINSI_LIST = Object.keys(WILAYAH)

function normalize(text) {
  return String(text ?? '')
    .toUpperCase()
    .replace(/[-–_]/g, ' ')
    .replace(/\s+/g, ' ')
}

const RSUD = /(?:^|[^A-Z])(RS UMUM DAERAH|RSUD|RUMAH SAKIT UMUM DAERAH)(?![A-Z])/

function detectSegment(seg) {
  let best = null
  for (const m of seg.matchAll(MATCHER)) {
    const entry = INDEX.get(m[1])
    const pre = seg.slice(Math.max(0, m.index - 24), m.index).match(PREFIX)
    const prefix = pre ? pre[1].replace(/\.$/, '') : null
    const provLevel = Boolean(prefix && PROV_LEVEL_PREFIX.test(prefix))
    const cand = { score: prefix ? 2 : 1, prov: entry.prov, kab: provLevel ? null : entry.kab }
    if (!best) best = cand
    else if (cand.prov === best.prov) {
      best = { score: Math.max(best.score, cand.score), prov: cand.prov, kab: best.kab ?? cand.kab }
    } else if (cand.score >= best.score) best = cand
  }
  return best
}

function detect(text) {
  const segs = normalize(text).split('|')
  for (let i = segs.length - 1; i >= 0; i--) {
    const hit = detectSegment(segs[i])
    if (hit) return hit
    if (i === segs.length - 1 && RSUD.test(segs[i])) return null
  }
  return null
}

const cache = new Map()

export function detectWilayah(lokasi, instansi) {
  const key = `${lokasi}\u0000${instansi}`
  let res = cache.get(key)
  if (!res) {
    const hit = detect(lokasi) ?? detect(instansi)
    res = { provinsi: hit?.prov ?? UNKNOWN_PROVINSI, kabkota: hit?.kab ?? '' }
    cache.set(key, res)
  }
  return res
}
