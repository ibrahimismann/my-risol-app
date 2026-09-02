// Lib/indonesia-admin.ts
// Database administrasi Indonesia: Provinsi, Kota/Kabupaten, Kecamatan, Kelurahan
// Koordinat pusat area masing-masing

export interface Province {
  name: string;
  lat: number;
  lng: number;
  cities: City[];
}

export interface City {
  name: string;
  type: 'kota' | 'kabupaten';
  lat: number;
  lng: number;
  districts: District[];
}

export interface District {
  name: string;
  lat: number;
  lng: number;
  villages: Village[];
}

export interface Village {
  name: string;
  lat: number;
  lng: number;
}

// Koordinat toko RisolPro (Jakarta)
export const STORE_LAT = -6.2088;
export const STORE_LNG = 106.8456;

// Database lengkap administrasi Indonesia
export const INDONESIA_ADMIN: Province[] = [
  // ===== ACEH =====
  {
    name: 'Aceh',
    lat: 4.6951,
    lng: 96.7494,
    cities: [
      {
        name: 'Banda Aceh',
        type: 'kota',
        lat: 5.5483,
        lng: 95.3238,
        districts: [
          {
            name: 'Baiturrahman',
            lat: 5.5510,
            lng: 95.3210,
            villages: [
              { name: 'Sukamakmur', lat: 5.5495, lng: 95.3195 },
              { name: 'Keuramat', lat: 5.5520, lng: 95.3225 },
              { name: 'Neu Beuracan', lat: 5.5505, lng: 95.3240 },
            ],
          },
          {
            name: 'Kuta Alam',
            lat: 5.5420,
            lng: 95.3320,
            villages: [
              { name: 'Punge Jurong', lat: 5.5430, lng: 95.3310 },
              { name: 'Punge Blang Cut', lat: 5.5415, lng: 95.3330 },
            ],
          },
          {
            name: 'Syiah Kuala',
            lat: 5.5570,
            lng: 95.3450,
            villages: [
              { name: 'Jeulingke', lat: 5.5560, lng: 95.3460 },
              { name: 'Lambhuk', lat: 5.5580, lng: 95.3440 },
            ],
          },
          {
            name: 'Banda Raya',
            lat: 5.5300,
            lng: 95.3200,
            villages: [
              { name: 'Lampoh Daya', lat: 5.5310, lng: 95.3190 },
              { name: 'Lamlagang', lat: 5.5290, lng: 95.3210 },
            ],
          },
          {
            name: 'Meuraxa',
            lat: 5.5200,
            lng: 95.3100,
            villages: [
              { name: 'Lamjam', lat: 5.5210, lng: 95.3090 },
              { name: 'Lam Glumpang', lat: 5.5190, lng: 95.3110 },
            ],
          },
          {
            name: 'Jaya Baru',
            lat: 5.5350,
            lng: 95.3050,
            villages: [
              { name: 'Lampulo', lat: 5.5360, lng: 95.3040 },
              { name: 'Peunayong', lat: 5.5340, lng: 95.3060 },
            ],
          },
          {
            name: 'Kuta Raja',
            lat: 5.5550,
            lng: 95.3150,
            villages: [
              { name: 'Kuta Laksana', lat: 5.5540, lng: 95.3160 },
            ],
          },
        ],
      },
      {
        name: 'Aceh Utara',
        type: 'kabupaten',
        lat: 4.8765,
        lng: 97.1100,
        districts: [
          {
            name: 'Lhoksukon',
            lat: 4.8700,
            lng: 97.1050,
            villages: [
              { name: 'Alue Lim', lat: 4.8710, lng: 97.1060 },
            ],
          },
          {
            name: 'Tanah Luas',
            lat: 4.9200,
            lng: 97.0800,
            villages: [
              { name: 'Keude Medang Ara', lat: 4.9210, lng: 97.0810 },
            ],
          },
        ],
      },
      {
        name: 'Aceh Selatan',
        type: 'kabupaten',
        lat: 3.0500,
        lng: 97.4500,
        districts: [
          {
            name: 'Tapak Tuan',
            lat: 3.0550,
            lng: 97.4520,
            villages: [
              { name: 'Kota Fajar', lat: 3.0560, lng: 97.4530 },
            ],
          },
        ],
      },
      {
        name: 'Aceh Timur',
        type: 'kabupaten',
        lat: 4.6333,
        lng: 97.6167,
        districts: [
          {
            name: 'Idi Rayeuk',
            lat: 4.6350,
            lng: 97.6180,
            villages: [
              { name: 'Tualang Cut', lat: 4.6360, lng: 97.6190 },
            ],
          },
        ],
      },
      {
        name: 'Aceh Tengah',
        type: 'kabupaten',
        lat: 4.4500,
        lng: 96.8000,
        districts: [
          {
            name: 'Takengon',
            lat: 4.4520,
            lng: 96.8020,
            villages: [
              { name: 'Simpang Tiga', lat: 4.4530, lng: 96.8030 },
            ],
          },
        ],
      },
    ],
  },

  // ===== SUMATERA UTARA =====
  {
    name: 'Sumatera Utara',
    lat: 2.1154,
    lng: 99.5451,
    cities: [
      {
        name: 'Medan',
        type: 'kota',
        lat: 3.5952,
        lng: 98.6722,
        districts: [
          {
            name: 'Medan Baru',
            lat: 3.5900,
            lng: 98.6700,
            villages: [
              { name: 'Palasari', lat: 3.5910, lng: 98.6710 },
              { name: 'Darussalam', lat: 3.5890, lng: 98.6690 },
            ],
          },
          {
            name: 'Medan Selayang',
            lat: 3.5650,
            lng: 98.6400,
            villages: [
              { name: 'Beringin', lat: 3.5660, lng: 98.6410 },
              { name: 'Simpang Selayang', lat: 3.5640, lng: 98.6390 },
            ],
          },
          {
            name: 'Medan Tuntungan',
            lat: 3.5300,
            lng: 98.6100,
            villages: [
              { name: 'Padang Bulan', lat: 3.5310, lng: 98.6110 },
              { name: 'Mangga', lat: 3.5290, lng: 98.6090 },
            ],
          },
          {
            name: 'Medan Area',
            lat: 3.5800,
            lng: 98.6800,
            villages: [
              { name: 'Gang Buntu', lat: 3.5810, lng: 98.6810 },
              { name: 'Meranti', lat: 3.5790, lng: 98.6790 },
            ],
          },
          {
            name: 'Medan Barat',
            lat: 3.6100,
            lng: 98.6500,
            villages: [
              { name: 'Glugur', lat: 3.6110, lng: 98.6510 },
              { name: 'Perintis', lat: 3.6090, lng: 98.6490 },
            ],
          },
          {
            name: 'Medan Timur',
            lat: 3.5950,
            lng: 98.7000,
            villages: [
              { name: 'Pandeglang', lat: 3.5960, lng: 98.7010 },
              { name: 'Perpungitian', lat: 3.5940, lng: 98.6990 },
            ],
          },
          {
            name: 'Medan Helvetia',
            lat: 3.6200,
            lng: 98.6600,
            villages: [
              { name: 'Helvetia', lat: 3.6210, lng: 98.6610 },
            ],
          },
          {
            name: 'Medan Johor',
            lat: 3.5500,
            lng: 98.6800,
            villages: [
              { name: 'Johor', lat: 3.5510, lng: 98.6810 },
            ],
          },
        ],
      },
      {
        name: 'Binjai',
        type: 'kota',
        lat: 3.6000,
        lng: 98.4850,
        districts: [
          {
            name: 'Binjai Utara',
            lat: 3.6100,
            lng: 98.4830,
            villages: [{ name: 'Cengkeh Tumbuk', lat: 3.6110, lng: 98.4840 }],
          },
          {
            name: 'Binjai Timur',
            lat: 3.6000,
            lng: 98.5000,
            villages: [{ name: 'Dwijaya Karya', lat: 3.6010, lng: 98.5010 }],
          },
        ],
      },
    ],
  },

  // ===== SUMATERA BARAT =====
  {
    name: 'Sumatera Barat',
    lat: -0.7399,
    lng: 100.8000,
    cities: [
      {
        name: 'Padang',
        type: 'kota',
        lat: -0.9471,
        lng: 100.4172,
        districts: [
          {
            name: 'Padang Barat',
            lat: -0.9500,
            lng: 100.4000,
            villages: [
              { name: 'Air Manis', lat: -0.9510, lng: 100.4010 },
              { name: 'Batang Arau', lat: -0.9490, lng: 100.3990 },
            ],
          },
          {
            name: 'Padang Utara',
            lat: -0.9200,
            lng: 100.4200,
            villages: [
              { name: 'Belanti', lat: -0.9210, lng: 100.4210 },
              { name: 'Lumurai', lat: -0.9190, lng: 100.4190 },
            ],
          },
          {
            name: 'Padang Timur',
            lat: -0.9450,
            lng: 100.4400,
            villages: [
              { name: 'Jati Baru', lat: -0.9460, lng: 100.4410 },
            ],
          },
          {
            name: 'Koto Tangah',
            lat: -0.9000,
            lng: 100.3800,
            villages: [
              { name: 'Bungus', lat: -0.9010, lng: 100.3810 },
            ],
          },
        ],
      },
      {
        name: 'Bukittinggi',
        type: 'kota',
        lat: -0.3057,
        lng: 100.3692,
        districts: [
          {
            name: 'Guguk Panjang',
            lat: -0.3060,
            lng: 100.3695,
            villages: [{ name: 'Sawah', lat: -0.3065, lng: 100.3700 }],
          },
        ],
      },
    ],
  },

  // ===== RIAU =====
  {
    name: 'Riau',
    lat: 1.8014,
    lng: 102.2528,
    cities: [
      {
        name: 'Pekanbaru',
        type: 'kota',
        lat: 0.5071,
        lng: 101.4478,
        districts: [
          {
            name: 'Sukajadi',
            lat: 0.5100,
            lng: 101.4400,
            villages: [
              { name: 'Jalan Padang', lat: 0.5110, lng: 101.4410 },
            ],
          },
          {
            name: 'Sail',
            lat: 0.5200,
            lng: 101.4300,
            villages: [
              { name: 'Rumbai', lat: 0.5210, lng: 101.4310 },
            ],
          },
          {
            name: 'Lima Puluh',
            lat: 0.4800,
            lng: 101.4500,
            villages: [
              { name: 'Harapan Jaya', lat: 0.4810, lng: 101.4510 },
            ],
          },
        ],
      },
      {
        name: 'Dumai',
        type: 'kota',
        lat: 1.6653,
        lng: 101.4448,
        districts: [
          {
            name: 'Dumai Barat',
            lat: 1.6660,
            lng: 101.4450,
            villages: [{ name: 'Bukit Batrem', lat: 1.6670, lng: 101.4460 }],
          },
        ],
      },
    ],
  },

  // ===== JAMBI =====
  {
    name: 'Jambi',
    lat: -1.4852,
    lng: 102.4381,
    cities: [
      {
        name: 'Jambi',
        type: 'kota',
        lat: -1.6102,
        lng: 103.6131,
        districts: [
          {
            name: 'Kota Baru',
            lat: -1.6100,
            lng: 103.6130,
            villages: [
              { name: 'Thehok', lat: -1.6110, lng: 103.6140 },
            ],
          },
          {
            name: 'Jelutung',
            lat: -1.6000,
            lng: 103.6200,
            villages: [
              { name: 'Murni', lat: -1.6010, lng: 103.6210 },
            ],
          },
          {
            name: 'Telanaipura',
            lat: -1.5800,
            lng: 103.6000,
            villages: [
              { name: 'Telanaipura', lat: -1.5810, lng: 103.6010 },
            ],
          },
        ],
      },
    ],
  },

  // ===== SUMATERA SELATAN =====
  {
    name: 'Sumatera Selatan',
    lat: -3.3194,
    lng: 103.9144,
    cities: [
      {
        name: 'Palembang',
        type: 'kota',
        lat: -2.9761,
        lng: 104.7754,
        districts: [
          {
            name: 'Ilir Timur I',
            lat: -2.9800,
            lng: 104.7800,
            villages: [
              { name: '17 Ilir', lat: -2.9810, lng: 104.7810 },
              { name: '30 Ilir', lat: -2.9790, lng: 104.7790 },
            ],
          },
          {
            name: 'Ilir Timur II',
            lat: -2.9700,
            lng: 104.7900,
            villages: [
              { name: 'Kemang Manis', lat: -2.9710, lng: 104.7910 },
            ],
          },
          {
            name: 'Ilir Barat I',
            lat: -2.9900,
            lng: 104.7600,
            villages: [
              { name: 'Lima Ilir', lat: -2.9910, lng: 104.7610 },
            ],
          },
          {
            name: 'Ilir Barat II',
            lat: -3.0000,
            lng: 104.7500,
            villages: [
              { name: 'Darat', lat: -3.0010, lng: 104.7510 },
            ],
          },
          {
            name: 'Seberang Ulu I',
            lat: -2.9500,
            lng: 104.7700,
            villages: [
              { name: 'Sako', lat: -2.9510, lng: 104.7710 },
            ],
          },
          {
            name: 'Seberang Ulu II',
            lat: -2.9400,
            lng: 104.7800,
            villages: [
              { name: 'Alang-alang Lebar', lat: -2.9410, lng: 104.7810 },
            ],
          },
          {
            name: 'Kalidoni',
            lat: -2.9300,
            lng: 104.7900,
            villages: [
              { name: 'Bukit Sangkal', lat: -2.9310, lng: 104.7910 },
            ],
          },
          {
            name: 'Sako',
            lat: -2.9200,
            lng: 104.8000,
            villages: [
              { name: 'Sako', lat: -2.9210, lng: 104.8010 },
            ],
          },
        ],
      },
      {
        name: 'Prabumulih',
        type: 'kota',
        lat: -3.4485,
        lng: 104.2329,
        districts: [
          {
            name: 'Prabumulih Barat',
            lat: -3.4490,
            lng: 104.2330,
            villages: [{ name: 'Pasir', lat: -3.4500, lng: 104.2340 }],
          },
        ],
      },
    ],
  },

  // ===== BENGKULU =====
  {
    name: 'Bengkulu',
    lat: -3.5778,
    lng: 102.3464,
    cities: [
      {
        name: 'Bengkulu',
        type: 'kota',
        lat: -3.7928,
        lng: 102.2608,
        districts: [
          {
            name: 'Ratu Samban',
            lat: -3.7930,
            lng: 102.2610,
            villages: [
              { name: 'Kebun Melati', lat: -3.7940, lng: 102.2620 },
            ],
          },
          {
            name: 'Sungai Rupat',
            lat: -3.8000,
            lng: 102.2700,
            villages: [
              { name: 'Pekan Sabtu', lat: -3.8010, lng: 102.2710 },
            ],
          },
          {
            name: 'Teluk Segara',
            lat: -3.7850,
            lng: 102.2550,
            villages: [
              { name: 'Bengkulu', lat: -3.7860, lng: 102.2560 },
            ],
          },
        ],
      },
    ],
  },

  // ===== LAMPUNG =====
  {
    name: 'Lampung',
    lat: -4.5586,
    lng: 105.4068,
    cities: [
      {
        name: 'Bandar Lampung',
        type: 'kota',
        lat: -5.4254,
        lng: 105.2580,
        districts: [
          {
            name: 'Tanjung Karang Pusat',
            lat: -5.4250,
            lng: 105.2580,
            villages: [
              { name: 'Gotong Royong', lat: -5.4260, lng: 105.2590 },
              { name: 'Kota Baru', lat: -5.4240, lng: 105.2570 },
            ],
          },
          {
            name: 'Tanjung Karang Timur',
            lat: -5.4200,
            lng: 105.2700,
            villages: [
              { name: 'Kedaton', lat: -5.4210, lng: 105.2710 },
            ],
          },
          {
            name: 'Tanjung Karang Barat',
            lat: -5.4300,
            lng: 105.2450,
            villages: [
              { name: 'Gedong Pakuon', lat: -5.4310, lng: 105.2460 },
            ],
          },
          {
            name: 'Tanjung Karang Selatan',
            lat: -5.4400,
            lng: 105.2550,
            villages: [
              { name: 'Rajabasa', lat: -5.4410, lng: 105.2560 },
            ],
          },
          {
            name: 'Panjang',
            lat: -5.4500,
            lng: 105.3000,
            villages: [
              { name: 'Panjang Selatan', lat: -5.4510, lng: 105.3010 },
            ],
          },
          {
            name: 'Kedaton',
            lat: -5.4000,
            lng: 105.2500,
            villages: [
              { name: 'Sidodadi', lat: -5.4010, lng: 105.2510 },
            ],
          },
        ],
      },
      {
        name: 'Metro',
        type: 'kota',
        lat: -5.1135,
        lng: 105.3066,
        districts: [
          {
            name: 'Metro Utara',
            lat: -5.1050,
            lng: 105.3060,
            villages: [{ name: 'Banjar', lat: -5.1060, lng: 105.3070 }],
          },
          {
            name: 'Metro Pusat',
            lat: -5.1135,
            lng: 105.3066,
            villages: [{ name: 'Yosomulyo', lat: -5.1145, lng: 105.3076 }],
          },
        ],
      },
    ],
  },

  // ===== BANTEN =====
  {
    name: 'Banten',
    lat: -6.4058,
    lng: 106.0640,
    cities: [
      {
        name: 'Tangerang',
        type: 'kota',
        lat: -6.1781,
        lng: 106.6319,
        districts: [
          {
            name: 'Tangerang',
            lat: -6.1780,
            lng: 106.6320,
            villages: [
              { name: 'Cikokol', lat: -6.1790, lng: 106.6330 },
              { name: 'Suka Asih', lat: -6.1770, lng: 106.6310 },
              { name: 'Suka Damai', lat: -6.1800, lng: 106.6300 },
            ],
          },
          {
            name: 'Karawaci',
            lat: -6.2000,
            lng: 106.6000,
            villages: [
              { name: 'Lestari', lat: -6.2010, lng: 106.6010 },
              { name: 'Pabuaran', lat: -6.1990, lng: 106.5990 },
            ],
          },
          {
            name: 'Pinang',
            lat: -6.1900,
            lng: 106.6500,
            villages: [
              { name: 'Kunciran', lat: -6.1910, lng: 106.6510 },
            ],
          },
          {
            name: 'Ciledug',
            lat: -6.2100,
            lng: 106.6600,
            villages: [
              { name: 'Paninggilan', lat: -6.2110, lng: 106.6610 },
            ],
          },
          {
            name: 'Larangan',
            lat: -6.2200,
            lng: 106.6400,
            villages: [
              { name: 'Larangan Utara', lat: -6.2210, lng: 106.6410 },
            ],
          },
        ],
      },
      {
        name: 'Tangerang Selatan',
        type: 'kota',
        lat: -6.3000,
        lng: 106.6500,
        districts: [
          {
            name: 'Serpong',
            lat: -6.3100,
            lng: 106.6600,
            villages: [
              { name: 'Serpong', lat: -6.3110, lng: 106.6610 },
              { name: 'Buaran', lat: -6.3090, lng: 106.6590 },
            ],
          },
          {
            name: 'Pondok Aren',
            lat: -6.2800,
            lng: 106.6700,
            villages: [
              { name: 'Pondok Kacang', lat: -6.2810, lng: 106.6710 },
            ],
          },
          {
            name: 'Ciputat',
            lat: -6.2900,
            lng: 106.6800,
            villages: [
              { name: 'Ciputat', lat: -6.2910, lng: 106.6810 },
            ],
          },
          {
            name: 'Pamulang',
            lat: -6.3200,
            lng: 106.6400,
            villages: [
              { name: 'Pamulang', lat: -6.3210, lng: 106.6410 },
            ],
          },
          {
            name: 'Tangsel',
            lat: -6.3000,
            lng: 106.6500,
            villages: [
              { name: 'Rengas', lat: -6.3010, lng: 106.6510 },
            ],
          },
        ],
      },
      {
        name: 'Serang',
        type: 'kota',
        lat: -6.1203,
        lng: 106.1503,
        districts: [
          {
            name: 'Serang',
            lat: -6.1200,
            lng: 106.1500,
            villages: [
              { name: 'Cimuncang', lat: -6.1210, lng: 106.1510 },
            ],
          },
        ],
      },
      {
        name: 'Cilegon',
        type: 'kota',
        lat: -6.0024,
        lng: 106.0555,
        districts: [
          {
            name: 'Cilegon',
            lat: -6.0020,
            lng: 106.0560,
            villages: [{ name: 'Tegalratu', lat: -6.0030, lng: 106.0570 }],
          },
        ],
      },
      {
        name: 'Tangerang',
        type: 'kabupaten',
        lat: -6.1781,
        lng: 106.6319,
        districts: [
          {
            name: 'Pasar Kemis',
            lat: -6.1600,
            lng: 106.5800,
            villages: [
              { name: 'Pasar Kemis', lat: -6.1610, lng: 106.5810 },
            ],
          },
          {
            name: 'Cikupa',
            lat: -6.2200,
            lng: 106.5600,
            villages: [
              { name: 'Cikupa', lat: -6.2210, lng: 106.5610 },
            ],
          },
          {
            name: 'Kosambi',
            lat: -6.1200,
            lng: 106.5800,
            villages: [
              { name: 'Kosambi', lat: -6.1210, lng: 106.5810 },
            ],
          },
        ],
      },
      {
        name: 'Lebak',
        type: 'kabupaten',
        lat: -6.5650,
        lng: 106.2100,
        districts: [
          {
            name: 'Rangkasbitung',
            lat: -6.5650,
            lng: 106.2100,
            villages: [{ name: 'Cijoro', lat: -6.5660, lng: 106.2110 }],
          },
        ],
      },
      {
        name: 'Pandeglang',
        type: 'kabupaten',
        lat: -6.3100,
        lng: 105.8400,
        districts: [
          {
            name: 'Pandeglang',
            lat: -6.3100,
            lng: 105.8400,
            villages: [{ name: 'Pandeglang', lat: -6.3110, lng: 105.8410 }],
          },
        ],
      },
    ],
  },

  // ===== DKI JAKARTA =====
  {
    name: 'DKI Jakarta',
    lat: -6.2088,
    lng: 106.8456,
    cities: [
      {
        name: 'Jakarta Pusat',
        type: 'kota',
        lat: -6.1862,
        lng: 106.8341,
        districts: [
          {
            name: 'Menteng',
            lat: -6.1860,
            lng: 106.8340,
            villages: [
              { name: 'Menteng', lat: -6.1870, lng: 106.8350 },
              { name: 'Pegangsaan', lat: -6.1850, lng: 106.8330 },
              { name: 'Gondangdia', lat: -6.1880, lng: 106.8320 },
            ],
          },
          {
            name: 'Tanah Abang',
            lat: -6.1900,
            lng: 106.8150,
            villages: [
              { name: 'Karet Tengsin', lat: -6.1910, lng: 106.8160 },
              { name: 'Bendungan Hilir', lat: -6.1890, lng: 106.8140 },
              { name: 'Kampung Bali', lat: -6.1920, lng: 106.8130 },
            ],
          },
          {
            name: 'Johar Baru',
            lat: -6.1850,
            lng: 106.8550,
            villages: [
              { name: 'Johar Baru', lat: -6.1860, lng: 106.8560 },
            ],
          },
          {
            name: 'Senopati',
            lat: -6.1950,
            lng: 106.8250,
            villages: [
              { name: 'Senopati', lat: -6.1960, lng: 106.8260 },
            ],
          },
          {
            name: 'Sawah Besar',
            lat: -6.1550,
            lng: 106.8300,
            villages: [
              { name: 'Mangga Besar', lat: -6.1560, lng: 106.8310 },
            ],
          },
          {
            name: 'Kemayoran',
            lat: -6.1650,
            lng: 106.8500,
            villages: [
              { name: 'Kemayoran', lat: -6.1660, lng: 106.8510 },
            ],
          },
        ],
      },
      {
        name: 'Jakarta Utara',
        type: 'kota',
        lat: -6.1219,
        lng: 106.8749,
        districts: [
          {
            name: 'Penjaringan',
            lat: -6.1100,
            lng: 106.8100,
            villages: [
              { name: 'Pluit', lat: -6.1110, lng: 106.8110 },
              { name: 'Muara Angke', lat: -6.1090, lng: 106.8090 },
            ],
          },
          {
            name: 'Tanjung Priok',
            lat: -6.1150,
            lng: 106.8800,
            villages: [
              { name: 'Tanjung Priok', lat: -6.1160, lng: 106.8810 },
            ],
          },
          {
            name: 'Pademangan',
            lat: -6.1200,
            lng: 106.8350,
            villages: [
              { name: 'Pademangan Barat', lat: -6.1210, lng: 106.8360 },
            ],
          },
          {
            name: 'Koja',
            lat: -6.1050,
            lng: 106.8700,
            villages: [
              { name: 'Koja', lat: -6.1060, lng: 106.8710 },
            ],
          },
          {
            name: 'Kelapa Gading',
            lat: -6.1500,
            lng: 106.9050,
            villages: [
              { name: 'Kelapa Gading', lat: -6.1510, lng: 106.9060 },
              { name: 'Pegangsaan Dua', lat: -6.1490, lng: 106.9040 },
            ],
          },
        ],
      },
      {
        name: 'Jakarta Barat',
        type: 'kota',
        lat: -6.1681,
        lng: 106.7588,
        districts: [
          {
            name: 'Grogol Petamburan',
            lat: -6.1680,
            lng: 106.7590,
            villages: [
              { name: 'Grogol', lat: -6.1690, lng: 106.7600 },
              { name: 'Tomang', lat: -6.1670, lng: 106.7580 },
            ],
          },
          {
            name: 'Tambora',
            lat: -6.1500,
            lng: 106.8100,
            villages: [
              { name: 'Tambora', lat: -6.1510, lng: 106.8110 },
              { name: 'Jembatan Besi', lat: -6.1490, lng: 106.8090 },
            ],
          },
          {
            name: 'Kebon Jeruk',
            lat: -6.1800,
            lng: 106.7700,
            villages: [
              { name: 'Kebon Jeruk', lat: -6.1810, lng: 106.7710 },
              { name: 'Duri Kepa', lat: -6.1790, lng: 106.7690 },
            ],
          },
          {
            name: 'Pal Merah',
            lat: -6.1900,
            lng: 106.7800,
            villages: [
              { name: 'Slipi', lat: -6.1910, lng: 106.7810 },
            ],
          },
          {
            name: 'Cengkareng',
            lat: -6.1600,
            lng: 106.7300,
            villages: [
              { name: 'Cengkareng Timur', lat: -6.1610, lng: 106.7310 },
            ],
          },
          {
            name: 'Kalideres',
            lat: -6.1650,
            lng: 106.7200,
            villages: [
              { name: 'Kalideres', lat: -6.1660, lng: 106.7210 },
            ],
          },
        ],
      },
      {
        name: 'Jakarta Selatan',
        type: 'kota',
        lat: -6.2615,
        lng: 106.8106,
        districts: [
          {
            name: 'Kebayoran Baru',
            lat: -6.2400,
            lng: 106.7950,
            villages: [
              { name: 'Sukabumi Selatan', lat: -6.2410, lng: 106.7960 },
              { name: 'Melawai', lat: -6.2390, lng: 106.7940 },
              { name: 'Gunung', lat: -6.2420, lng: 106.7930 },
            ],
          },
          {
            name: 'Kebayoran Lama',
            lat: -6.2800,
            lng: 106.7700,
            villages: [
              { name: 'Kebayoran Lama', lat: -6.2810, lng: 106.7710 },
              { name: 'Gandaria Utara', lat: -6.2790, lng: 106.7690 },
            ],
          },
          {
            name: 'Pancoran',
            lat: -6.2500,
            lng: 106.8500,
            villages: [
              { name: 'Pancoran', lat: -6.2510, lng: 106.8510 },
              { name: 'Kalibata', lat: -6.2490, lng: 106.8490 },
            ],
          },
          {
            name: 'Tebet',
            lat: -6.2300,
            lng: 106.8600,
            villages: [
              { name: 'Tebet Barat', lat: -6.2310, lng: 106.8610 },
              { name: 'Tebet Timur', lat: -6.2290, lng: 106.8590 },
            ],
          },
          {
            name: 'Mampang Prapatan',
            lat: -6.2550,
            lng: 106.8300,
            villages: [
              { name: 'Mampang Prapatan', lat: -6.2560, lng: 106.8310 },
            ],
          },
          {
            name: 'Pasar Minggu',
            lat: -6.2900,
            lng: 106.8400,
            villages: [
              { name: 'Pasar Minggu', lat: -6.2910, lng: 106.8410 },
            ],
          },
          {
            name: 'Jagakarsa',
            lat: -6.3100,
            lng: 106.8200,
            villages: [
              { name: 'Jagakarsa', lat: -6.3110, lng: 106.8210 },
            ],
          },
          {
            name: 'Setiabudi',
            lat: -6.2200,
            lng: 106.8300,
            villages: [
              { name: 'Karet', lat: -6.2210, lng: 106.8310 },
            ],
          },
        ],
      },
      {
        name: 'Jakarta Timur',
        type: 'kota',
        lat: -6.2250,
        lng: 106.9004,
        districts: [
          {
            name: 'Matraman',
            lat: -6.1850,
            lng: 106.8600,
            villages: [
              { name: 'Pisangan Baru', lat: -6.1860, lng: 106.8610 },
            ],
          },
          {
            name: 'Jatinegara',
            lat: -6.2000,
            lng: 106.8700,
            villages: [
              { name: 'Jatinegara', lat: -6.2010, lng: 106.8710 },
              { name: 'Cipinang Cempedak', lat: -6.1990, lng: 106.8690 },
            ],
          },
          {
            name: 'Kramat',
            lat: -6.1750,
            lng: 106.8550,
            villages: [
              { name: 'Kramat', lat: -6.1760, lng: 106.8560 },
            ],
          },
          {
            name: 'Pulo Gadung',
            lat: -6.1900,
            lng: 106.9000,
            villages: [
              { name: 'Pulo Gadung', lat: -6.1910, lng: 106.9010 },
            ],
          },
          {
            name: 'Cakung',
            lat: -6.1800,
            lng: 106.9300,
            villages: [
              { name: 'Cakung', lat: -6.1810, lng: 106.9310 },
            ],
          },
          {
            name: 'Duren Sawit',
            lat: -6.2300,
            lng: 106.8900,
            villages: [
              { name: 'Duren Sawit', lat: -6.2310, lng: 106.8910 },
            ],
          },
          {
            name: 'Kramat Jati',
            lat: -6.2600,
            lng: 106.8700,
            villages: [
              { name: 'Kramat Jati', lat: -6.2610, lng: 106.8710 },
            ],
          },
          {
            name: 'Makasar',
            lat: -6.2900,
            lng: 106.8800,
            villages: [
              { name: 'Makasar', lat: -6.2910, lng: 106.8810 },
            ],
          },
          {
            name: 'Ciracas',
            lat: -6.3100,
            lng: 106.8900,
            villages: [
              { name: 'Ciracas', lat: -6.3110, lng: 106.8910 },
            ],
          },
          {
            name: 'Cipayung',
            lat: -6.3300,
            lng: 106.9000,
            villages: [
              { name: 'Cipayung', lat: -6.3310, lng: 106.9010 },
            ],
          },
        ],
      },
      {
        name: 'Kepulauan Seribu',
        type: 'kota',
        lat: -5.7203,
        lng: 106.5566,
        districts: [
          {
            name: 'Kepulauan Seribu Utara',
            lat: -5.7200,
            lng: 106.5570,
            villages: [{ name: 'Pulau Panggang', lat: -5.7210, lng: 106.5580 }],
          },
        ],
      },
    ],
  },

  // ===== JAWA BARAT =====
  {
    name: 'Jawa Barat',
    lat: -6.8896,
    lng: 107.6109,
    cities: [
      {
        name: 'Bandung',
        type: 'kota',
        lat: -6.9175,
        lng: 107.6191,
        districts: [
          {
            name: 'Coblong',
            lat: -6.8950,
            lng: 107.6150,
            villages: [
              { name: 'Dago', lat: -6.8960, lng: 107.6160 },
              { name: 'Lebakgede', lat: -6.8940, lng: 107.6140 },
              { name: 'Cipaganti', lat: -6.8970, lng: 107.6130 },
            ],
          },
          {
            name: 'Cibeunying Kaler',
            lat: -6.8850,
            lng: 107.6300,
            villages: [
              { name: 'Cihampelas', lat: -6.8860, lng: 107.6310 },
              { name: 'Caringin', lat: -6.8840, lng: 107.6290 },
            ],
          },
          {
            name: 'Cibeunying Kidul',
            lat: -6.9050,
            lng: 107.6400,
            villages: [
              { name: 'Cikutra', lat: -6.9060, lng: 107.6410 },
            ],
          },
          {
            name: 'Kiaracondong',
            lat: -6.9200,
            lng: 107.6350,
            villages: [
              { name: 'Kiaracondong', lat: -6.9210, lng: 107.6360 },
            ],
          },
          {
            name: 'Batununggal',
            lat: -6.9300,
            lng: 107.6200,
            villages: [
              { name: 'Batununggal', lat: -6.9310, lng: 107.6210 },
            ],
          },
          {
            name: 'Sumur Bandung',
            lat: -6.9100,
            lng: 107.6050,
            villages: [
              { name: 'Sumur Bandung', lat: -6.9110, lng: 107.6060 },
            ],
          },
          {
            name: 'Lengkong',
            lat: -6.9350,
            lng: 107.6100,
            villages: [
              { name: 'Lengkong', lat: -6.9360, lng: 107.6110 },
              { name: 'Buah Batu', lat: -6.9340, lng: 107.6090 },
            ],
          },
          {
            name: 'Arcamanik',
            lat: -6.9250,
            lng: 107.6600,
            villages: [
              { name: 'Arcamanik', lat: -6.9260, lng: 107.6610 },
            ],
          },
        ],
      },
      {
        name: 'Bekasi',
        type: 'kota',
        lat: -6.2349,
        lng: 106.9896,
        districts: [
          {
            name: 'Bekasi Timur',
            lat: -6.2350,
            lng: 106.9900,
            villages: [
              { name: 'Bekasi Jaya', lat: -6.2360, lng: 106.9910 },
            ],
          },
          {
            name: 'Bekasi Barat',
            lat: -6.2400,
            lng: 106.9700,
            villages: [
              { name: 'Kota Baru', lat: -6.2410, lng: 106.9710 },
            ],
          },
          {
            name: 'Bekasi Utara',
            lat: -6.2200,
            lng: 106.9950,
            villages: [
              { name: 'Bekasi Utara', lat: -6.2210, lng: 106.9960 },
            ],
          },
          {
            name: 'Bekasi Selatan',
            lat: -6.2500,
            lng: 106.9900,
            villages: [
              { name: 'Jaka Mulya', lat: -6.2510, lng: 106.9910 },
            ],
          },
        ],
      },
      {
        name: 'Depok',
        type: 'kota',
        lat: -6.4025,
        lng: 106.7942,
        districts: [
          {
            name: 'Pancoran Mas',
            lat: -6.4020,
            lng: 106.7940,
            villages: [
              { name: 'Pancoran Mas', lat: -6.4030, lng: 106.7950 },
              { name: 'Depok', lat: -6.4010, lng: 106.7930 },
            ],
          },
          {
            name: 'Beji',
            lat: -6.3800,
            lng: 106.8200,
            villages: [
              { name: 'Beji', lat: -6.3810, lng: 106.8210 },
            ],
          },
          {
            name: 'Sawangan',
            lat: -6.4200,
            lng: 106.7700,
            villages: [
              { name: 'Sawangan', lat: -6.4210, lng: 106.7710 },
            ],
          },
          {
            name: 'Limo',
            lat: -6.3900,
            lng: 106.7800,
            villages: [
              { name: 'Limo', lat: -6.3910, lng: 106.7810 },
            ],
          },
          {
            name: 'Cimanggis',
            lat: -6.4100,
            lng: 106.8100,
            villages: [
              { name: 'Cimanggis', lat: -6.4110, lng: 106.8110 },
            ],
          },
          {
            name: 'Tapos',
            lat: -6.4350,
            lng: 106.8450,
            villages: [
              { name: 'Cimpaeun', lat: -6.4360, lng: 106.8460 },
              { name: 'Tapos', lat: -6.4340, lng: 106.8440 },
              { name: 'Leuwinanggung', lat: -6.4370, lng: 106.8470 },
              { name: 'Sukatani', lat: -6.4330, lng: 106.8430 },
              { name: 'Cilangkap', lat: -6.4380, lng: 106.8480 },
              { name: 'Jatijajar', lat: -6.4320, lng: 106.8420 },
            ],
          },
          {
            name: 'Cipayung',
            lat: -6.4500,
            lng: 106.8300,
            villages: [
              { name: 'Cipayung', lat: -6.4510, lng: 106.8310 },
              { name: 'Pondok Rangon', lat: -6.4490, lng: 106.8290 },
              { name: 'Cipayung Girang', lat: -6.4520, lng: 106.8320 },
            ],
          },
          {
            name: 'Cilodong',
            lat: -6.4300,
            lng: 106.8200,
            villages: [
              { name: 'Cilodong', lat: -6.4310, lng: 106.8210 },
              { name: 'Sukamaju', lat: -6.4290, lng: 106.8190 },
              { name: 'Kalimulya', lat: -6.4320, lng: 106.8220 },
            ],
          },
          {
            name: 'Cinere',
            lat: -6.3700,
            lng: 106.7900,
            villages: [
              { name: 'Cinere', lat: -6.3710, lng: 106.7910 },
              { name: 'Gandul', lat: -6.3690, lng: 106.7890 },
              { name: 'Pangkalan Jati', lat: -6.3720, lng: 106.7920 },
            ],
          },
          {
            name: 'Bojong Sari',
            lat: -6.4400,
            lng: 106.7500,
            villages: [
              { name: 'Bojong Sari', lat: -6.4410, lng: 106.7510 },
            ],
          },
        ],
      },
      {
        name: 'Bogor',
        type: 'kota',
        lat: -6.5944,
        lng: 106.7892,
        districts: [
          {
            name: 'Bogor Tengah',
            lat: -6.5940,
            lng: 106.7890,
            villages: [
              { name: 'Pabaton', lat: -6.5950, lng: 106.7900 },
              { name: 'Cibogor', lat: -6.5930, lng: 106.7880 },
            ],
          },
          {
            name: 'Bogor Utara',
            lat: -6.5700,
            lng: 106.7900,
            villages: [
              { name: 'Ciluar', lat: -6.5710, lng: 106.7910 },
            ],
          },
          {
            name: 'Bogor Selatan',
            lat: -6.6200,
            lng: 106.7900,
            villages: [
              { name: 'Ranggamekar', lat: -6.6210, lng: 106.7910 },
            ],
          },
        ],
      },
      {
        name: 'Cimahi',
        type: 'kota',
        lat: -6.8841,
        lng: 107.5347,
        districts: [
          {
            name: 'Cimahi Utara',
            lat: -6.8750,
            lng: 107.5350,
            villages: [{ name: 'Cimahi', lat: -6.8760, lng: 107.5360 }],
          },
          {
            name: 'Cimahi Tengah',
            lat: -6.8840,
            lng: 107.5350,
            villages: [{ name: 'Baros', lat: -6.8850, lng: 107.5360 }],
          },
        ],
      },
      {
        name: 'Karawang',
        type: 'kabupaten',
        lat: -6.3114,
        lng: 107.3146,
        districts: [
          {
            name: 'Karawang',
            lat: -6.3110,
            lng: 107.3150,
            villages: [{ name: 'Karawang Wetan', lat: -6.3120, lng: 107.3160 }],
          },
        ],
      },
      {
        name: 'Bekasi',
        type: 'kabupaten',
        lat: -6.2349,
        lng: 106.9896,
        districts: [
          {
            name: 'Tambun Selatan',
            lat: -6.2200,
            lng: 107.1000,
            villages: [{ name: 'Tambun', lat: -6.2210, lng: 107.1010 }],
          },
        ],
      },
    ],
  },

  // ===== JAWA TENGAH =====
  {
    name: 'Jawa Tengah',
    lat: -7.1510,
    lng: 110.1403,
    cities: [
      {
        name: 'Semarang',
        type: 'kota',
        lat: -6.9666,
        lng: 110.4196,
        districts: [
          {
            name: 'Semarang Tengah',
            lat: -6.9670,
            lng: 110.4200,
            villages: [
              { name: 'Pekunden', lat: -6.9680, lng: 110.4210 },
              { name: 'Pandansari', lat: -6.9660, lng: 110.4190 },
            ],
          },
          {
            name: 'Semarang Utara',
            lat: -6.9500,
            lng: 110.4100,
            villages: [
              { name: 'Bandarharjo', lat: -6.9510, lng: 110.4110 },
            ],
          },
          {
            name: 'Semarang Selatan',
            lat: -6.9850,
            lng: 110.4200,
            villages: [
              { name: 'Mugassari', lat: -6.9860, lng: 110.4210 },
            ],
          },
          {
            name: 'Genuk',
            lat: -6.9600,
            lng: 110.4600,
            villages: [
              { name: 'Bangetayu', lat: -6.9610, lng: 110.4610 },
            ],
          },
          {
            name: 'Gayamsari',
            lat: -6.9800,
            lng: 110.4500,
            villages: [
              { name: 'Gayamsari', lat: -6.9810, lng: 110.4510 },
            ],
          },
        ],
      },
      {
        name: 'Solo',
        type: 'kota',
        lat: -7.5755,
        lng: 110.8243,
        districts: [
          {
            name: 'Laweyan',
            lat: -7.5600,
            lng: 110.8200,
            villages: [
              { name: 'Pajang', lat: -7.5610, lng: 110.8210 },
            ],
          },
          {
            name: 'Serengan',
            lat: -7.5800,
            lng: 110.8250,
            villages: [
              { name: 'Serengan', lat: -7.5810, lng: 110.8260 },
            ],
          },
          {
            name: 'Kota Pasar Kliwon',
            lat: -7.5850,
            lng: 110.8300,
            villages: [
              { name: 'Pasar Kliwon', lat: -7.5860, lng: 110.8310 },
            ],
          },
          {
            name: 'Jebres',
            lat: -7.5650,
            lng: 110.8400,
            villages: [
              { name: 'Jebres', lat: -7.5660, lng: 110.8410 },
            ],
          },
          {
            name: 'Banjarsari',
            lat: -7.5550,
            lng: 110.8300,
            villages: [
              { name: 'Banjarsari', lat: -7.5560, lng: 110.8310 },
            ],
          },
        ],
      },
      {
        name: 'Pekalongan',
        type: 'kota',
        lat: -6.8897,
        lng: 109.6753,
        districts: [
          {
            name: 'Pekalongan Utara',
            lat: -6.8800,
            lng: 109.6750,
            villages: [{ name: 'Kramat', lat: -6.8810, lng: 109.6760 }],
          },
          {
            name: 'Pekalongan Barat',
            lat: -6.8900,
            lng: 109.6650,
            villages: [{ name: 'Pekuncen', lat: -6.8910, lng: 109.6660 }],
          },
        ],
      },
      {
        name: 'Tegal',
        type: 'kota',
        lat: -6.8694,
        lng: 109.1403,
        districts: [
          {
            name: 'Tegal Barat',
            lat: -6.8700,
            lng: 109.1400,
            villages: [{ name: 'Puteran', lat: -6.8710, lng: 109.1410 }],
          },
        ],
      },
    ],
  },

  // ===== DI YOGYAKARTA =====
  {
    name: 'DI Yogyakarta',
    lat: -7.7956,
    lng: 110.3695,
    cities: [
      {
        name: 'Yogyakarta',
        type: 'kota',
        lat: -7.7956,
        lng: 110.3695,
        districts: [
          {
            name: 'Gondokusuman',
            lat: -7.7950,
            lng: 110.3700,
            villages: [
              { name: 'Notoprajan', lat: -7.7960, lng: 110.3710 },
              { name: 'Prawirodirjan', lat: -7.7940, lng: 110.3690 },
            ],
          },
          {
            name: 'Danurejan',
            lat: -7.8000,
            lng: 110.3750,
            villages: [
              { name: 'Tamanmartani', lat: -7.8010, lng: 110.3760 },
            ],
          },
          {
            name: 'Kota Gede',
            lat: -7.8100,
            lng: 110.3950,
            villages: [
              { name: 'Nogotirto', lat: -7.8110, lng: 110.3960 },
            ],
          },
          {
            name: 'Umbulharjo',
            lat: -7.8200,
            lng: 110.3700,
            villages: [
              { name: 'Suryatmajan', lat: -7.8210, lng: 110.3710 },
            ],
          },
          {
            name: 'Kotagede',
            lat: -7.8150,
            lng: 110.4000,
            villages: [
              { name: 'Karangnongko', lat: -7.8160, lng: 110.4010 },
            ],
          },
          {
            name: 'Mergangsan',
            lat: -7.8050,
            lng: 110.3650,
            villages: [
              { name: 'Brontokusuman', lat: -7.8060, lng: 110.3660 },
            ],
          },
          {
            name: 'Ngampilan',
            lat: -7.8080,
            lng: 110.3580,
            villages: [
              { name: 'Notoprajan', lat: -7.8090, lng: 110.3590 },
            ],
          },
          {
            name: 'Wirobrajan',
            lat: -7.8000,
            lng: 110.3550,
            villages: [
              { name: 'Wirobrajan', lat: -7.8010, lng: 110.3560 },
            ],
          },
          {
            name: 'Mantrijeron',
            lat: -7.8120,
            lng: 110.3520,
            villages: [
              { name: 'Mantrijeron', lat: -7.8130, lng: 110.3530 },
            ],
          },
          {
            name: 'Tegalrejo',
            lat: -7.7850,
            lng: 110.3550,
            villages: [
              { name: 'Tegalrejo', lat: -7.7860, lng: 110.3560 },
            ],
          },
          {
            name: 'Gondomanan',
            lat: -7.7980,
            lng: 110.3640,
            villages: [
              { name: 'Panembahan', lat: -7.7990, lng: 110.3650 },
            ],
          },
          {
            name: 'Ngupasan',
            lat: -7.8030,
            lng: 110.3620,
            villages: [
              { name: 'Ngupasan', lat: -7.8040, lng: 110.3630 },
            ],
          },
        ],
      },
      {
        name: 'Sleman',
        type: 'kabupaten',
        lat: -7.7167,
        lng: 110.3557,
        districts: [
          {
            name: 'Godean',
            lat: -7.7500,
            lng: 110.3200,
            villages: [{ name: 'Godean', lat: -7.7510, lng: 110.3210 }],
          },
          {
            name: 'Depok',
            lat: -7.7300,
            lng: 110.3600,
            villages: [{ name: 'Catur Tunggal', lat: -7.7310, lng: 110.3610 }],
          },
          {
            name: 'Mlati',
            lat: -7.7700,
            lng: 110.3700,
            villages: [{ name: 'Mlati', lat: -7.7710, lng: 110.3710 }],
          },
          {
            name: 'Sleman',
            lat: -7.7170,
            lng: 110.3560,
            villages: [{ name: 'Catur Tunggal', lat: -7.7180, lng: 110.3570 }],
          },
          {
            name: 'Kalasan',
            lat: -7.7500,
            lng: 110.4200,
            villages: [{ name: 'Tirtomartani', lat: -7.7510, lng: 110.4210 }],
          },
          {
            name: 'Berbah',
            lat: -7.7800,
            lng: 110.4300,
            villages: [{ name: 'Tegaltirto', lat: -7.7810, lng: 110.4310 }],
          },
        ],
      },
      {
        name: 'Bantul',
        type: 'kabupaten',
        lat: -7.8886,
        lng: 110.3288,
        districts: [
          {
            name: 'Bantul',
            lat: -7.8890,
            lng: 110.3290,
            villages: [{ name: 'Palbapang', lat: -7.8900, lng: 110.3300 }],
          },
          {
            name: 'Kasihan',
            lat: -7.8200,
            lng: 110.3300,
            villages: [{ name: 'Singo Martani', lat: -7.8210, lng: 110.3310 }],
          },
          {
            name: 'Sewon',
            lat: -7.8050,
            lng: 110.3500,
            villages: [{ name: 'Bantul', lat: -7.8060, lng: 110.3510 }],
          },
          {
            name: 'Sedayu',
            lat: -7.8400,
            lng: 110.3100,
            villages: [{ name: 'Sedayu', lat: -7.8410, lng: 110.3110 }],
          },
        ],
      },
      {
        name: 'Gunung Kidul',
        type: 'kabupaten',
        lat: -7.9853,
        lng: 110.6131,
        districts: [
          {
            name: 'Wonosari',
            lat: -7.9850,
            lng: 110.6130,
            villages: [{ name: 'Wonosari', lat: -7.9860, lng: 110.6140 }],
          },
        ],
      },
      {
        name: 'Kulon Progo',
        type: 'kabupaten',
        lat: -7.8288,
        lng: 110.1006,
        districts: [
          {
            name: 'Wates',
            lat: -7.8290,
            lng: 110.1010,
            villages: [{ name: 'Wates', lat: -7.8300, lng: 110.1020 }],
          },
        ],
      },
    ],
  },

  // ===== JAWA TIMUR =====
  {
    name: 'Jawa Timur',
    lat: -7.5361,
    lng: 112.2384,
    cities: [
      {
        name: 'Surabaya',
        type: 'kota',
        lat: -7.2575,
        lng: 112.7521,
        districts: [
          {
            name: 'Gubeng',
            lat: -7.2750,
            lng: 112.7550,
            villages: [
              { name: 'Gubeng', lat: -7.2760, lng: 112.7560 },
              { name: 'Kertajaya', lat: -7.2740, lng: 112.7540 },
            ],
          },
          {
            name: 'Wonokromo',
            lat: -7.3000,
            lng: 112.7400,
            villages: [
              { name: 'Wonokromo', lat: -7.3010, lng: 112.7410 },
              { name: 'Jagir', lat: -7.2990, lng: 112.7390 },
            ],
          },
          {
            name: 'Tegalsari',
            lat: -7.2700,
            lng: 112.7400,
            villages: [
              { name: 'Tegalsari', lat: -7.2710, lng: 112.7410 },
            ],
          },
          {
            name: 'Genteng',
            lat: -7.2600,
            lng: 112.7400,
            villages: [
              { name: 'Genteng', lat: -7.2610, lng: 112.7410 },
              { name: 'Kapasan', lat: -7.2590, lng: 112.7390 },
            ],
          },
          {
            name: 'Kenjeran',
            lat: -7.2400,
            lng: 112.7900,
            villages: [
              { name: 'Kenjeran', lat: -7.2410, lng: 112.7910 },
            ],
          },
          {
            name: 'Lakarsantri',
            lat: -7.3200,
            lng: 112.7000,
            villages: [
              { name: 'Lakarsantri', lat: -7.3210, lng: 112.7010 },
            ],
          },
          {
            name: 'WaliKota',
            lat: -7.2900,
            lng: 112.7300,
            villages: [
              { name: 'WaliKota', lat: -7.2910, lng: 112.7310 },
            ],
          },
          {
            name: 'Sukomanunggal',
            lat: -7.2850,
            lng: 112.7100,
            villages: [
              { name: 'Sukomanunggal', lat: -7.2860, lng: 112.7110 },
            ],
          },
          {
            name: 'Benowo',
            lat: -7.3100,
            lng: 112.6700,
            villages: [
              { name: 'Benowo', lat: -7.3110, lng: 112.6710 },
            ],
          },
          {
            name: 'Asemrowo',
            lat: -7.2600,
            lng: 112.7000,
            villages: [
              { name: 'Asemrowo', lat: -7.2610, lng: 112.7010 },
            ],
          },
          {
            name: 'Semampir',
            lat: -7.2350,
            lng: 112.7600,
            villages: [
              { name: 'Semampir', lat: -7.2360, lng: 112.7610 },
            ],
          },
        ],
      },
      {
        name: 'Malang',
        type: 'kota',
        lat: -7.9666,
        lng: 112.6326,
        districts: [
          {
            name: 'Klojen',
            lat: -7.9670,
            lng: 112.6330,
            villages: [
              { name: 'Klojen', lat: -7.9680, lng: 112.6340 },
              { name: 'Kasihan', lat: -7.9660, lng: 112.6320 },
            ],
          },
          {
            name: 'Blimbing',
            lat: -7.9500,
            lng: 112.6600,
            villages: [
              { name: 'Blimbing', lat: -7.9510, lng: 112.6610 },
            ],
          },
          {
            name: 'Kedungkandang',
            lat: -7.9800,
            lng: 112.6500,
            villages: [
              { name: 'Kedungkandang', lat: -7.9810, lng: 112.6510 },
            ],
          },
          {
            name: 'Sukun',
            lat: -7.9900,
            lng: 112.6200,
            villages: [
              { name: 'Sukun', lat: -7.9910, lng: 112.6210 },
            ],
          },
          {
            name: 'Ketawanggede',
            lat: -7.9400,
            lng: 112.6200,
            villages: [
              { name: 'Ketawanggede', lat: -7.9410, lng: 112.6210 },
            ],
          },
          {
            name: 'Lowokwaru',
            lat: -7.9550,
            lng: 112.6100,
            villages: [
              { name: 'Lowokwaru', lat: -7.9560, lng: 112.6110 },
            ],
          },
        ],
      },
      {
        name: 'Kediri',
        type: 'kota',
        lat: -7.8163,
        lng: 112.0166,
        districts: [
          {
            name: 'Kota',
            lat: -7.8160,
            lng: 112.0170,
            villages: [
              { name: 'Banjaran', lat: -7.8170, lng: 112.0180 },
            ],
          },
        ],
      },
      {
        name: 'Blitar',
        type: 'kota',
        lat: -8.0957,
        lng: 112.1631,
        districts: [
          {
            name: 'Kepanjenkidul',
            lat: -8.0960,
            lng: 112.1630,
            villages: [{ name: 'Kepanjenkidul', lat: -8.0970, lng: 112.1640 }],
          },
        ],
      },
      {
        name: 'Probolinggo',
        type: 'kota',
        lat: -7.7543,
        lng: 113.2159,
        districts: [
          {
            name: 'Kanigaran',
            lat: -7.7540,
            lng: 113.2160,
            villages: [{ name: 'Kanigaran', lat: -7.7550, lng: 113.2170 }],
          },
        ],
      },
      {
        name: 'Pasuruan',
        type: 'kota',
        lat: -7.6450,
        lng: 112.9075,
        districts: [
          {
            name: 'Gadingrejo',
            lat: -7.6450,
            lng: 112.9080,
            villages: [{ name: 'Gadingrejo', lat: -7.6460, lng: 112.9090 }],
          },
        ],
      },
      {
        name: 'Mojokerto',
        type: 'kota',
        lat: -7.4663,
        lng: 112.4346,
        districts: [
          {
            name: 'Magersari',
            lat: -7.4660,
            lng: 112.4350,
            villages: [{ name: 'Magersari', lat: -7.4670, lng: 112.4360 }],
          },
        ],
      },
      {
        name: 'Sidoarjo',
        type: 'kabupaten',
        lat: -7.4523,
        lng: 112.7182,
        districts: [
          {
            name: 'Sidoarjo',
            lat: -7.4520,
            lng: 112.7180,
            villages: [
              { name: 'Sidoarjo', lat: -7.4530, lng: 112.7190 },
            ],
          },
          {
            name: 'Waru',
            lat: -7.3500,
            lng: 112.7300,
            villages: [
              { name: 'Waru', lat: -7.3510, lng: 112.7310 },
            ],
          },
        ],
      },
      {
        name: 'Gresik',
        type: 'kabupaten',
        lat: -7.1400,
        lng: 112.6500,
        districts: [
          {
            name: 'Gresik',
            lat: -7.1400,
            lng: 112.6500,
            villages: [{ name: 'Kebungson', lat: -7.1410, lng: 112.6510 }],
          },
        ],
      },
      {
        name: 'Lamongan',
        type: 'kabupaten',
        lat: -7.1250,
        lng: 112.4200,
        districts: [
          {
            name: 'Lamongan',
            lat: -7.1250,
            lng: 112.4200,
            villages: [{ name: 'Sukodadi', lat: -7.1260, lng: 112.4210 }],
          },
        ],
      },
      {
        name: 'Madiun',
        type: 'kota',
        lat: -7.6313,
        lng: 111.5239,
        districts: [
          {
            name: 'Kartoharjo',
            lat: -7.6310,
            lng: 111.5240,
            villages: [{ name: 'Kartoharjo', lat: -7.6320, lng: 111.5250 }],
          },
        ],
      },
      {
        name: 'Magetan',
        type: 'kabupaten',
        lat: -7.6400,
        lng: 111.3200,
        districts: [
          {
            name: 'Magetan',
            lat: -7.6400,
            lng: 111.3200,
            villages: [{ name: 'Magetan', lat: -7.6410, lng: 111.3210 }],
          },
        ],
      },
    ],
  },

  // ===== BALI =====
  {
    name: 'Bali',
    lat: -8.3405,
    lng: 115.0920,
    cities: [
      {
        name: 'Denpasar',
        type: 'kota',
        lat: -8.6500,
        lng: 115.2167,
        districts: [
          {
            name: 'Denpasar Selatan',
            lat: -8.6600,
            lng: 115.2150,
            villages: [
              { name: 'Panjer', lat: -8.6610, lng: 115.2160 },
              { name: 'Sesetan', lat: -8.6590, lng: 115.2140 },
            ],
          },
          {
            name: 'Denpasar Timur',
            lat: -8.6500,
            lng: 115.2300,
            villages: [
              { name: 'Renon', lat: -8.6510, lng: 115.2310 },
              { name: 'Sidakarya', lat: -8.6490, lng: 115.2290 },
            ],
          },
          {
            name: 'Denpasar Utara',
            lat: -8.6300,
            lng: 115.2100,
            villages: [
              { name: 'Panjer', lat: -8.6310, lng: 115.2110 },
            ],
          },
          {
            name: 'Denpasar Barat',
            lat: -8.6500,
            lng: 115.1950,
            villages: [
              { name: 'Dauh Puri', lat: -8.6510, lng: 115.1960 },
            ],
          },
        ],
      },
      {
        name: 'Badung',
        type: 'kabupaten',
        lat: -8.5819,
        lng: 115.1772,
        districts: [
          {
            name: 'Kuta',
            lat: -8.7260,
            lng: 115.1740,
            villages: [
              { name: 'Kuta', lat: -8.7270, lng: 115.1750 },
              { name: 'Tuban', lat: -8.7250, lng: 115.1730 },
            ],
          },
          {
            name: 'Kuta Selatan',
            lat: -8.8100,
            lng: 115.1800,
            villages: [
              { name: 'Nusa Dua', lat: -8.8110, lng: 115.1810 },
              { name: 'Jimbaran', lat: -8.8090, lng: 115.1790 },
            ],
          },
          {
            name: 'Kuta Utara',
            lat: -8.6700,
            lng: 115.1650,
            villages: [
              { name: 'Seminyak', lat: -8.6710, lng: 115.1660 },
            ],
          },
          {
            name: 'Mengwi',
            lat: -8.5400,
            lng: 115.1700,
            villages: [
              { name: 'Mengwi', lat: -8.5410, lng: 115.1710 },
            ],
          },
        ],
      },
      {
        name: 'Gianyar',
        type: 'kabupaten',
        lat: -8.5447,
        lng: 115.3389,
        districts: [
          {
            name: 'Gianyar',
            lat: -8.5450,
            lng: 115.3390,
            villages: [
              { name: 'Gianyar', lat: -8.5460, lng: 115.3400 },
            ],
          },
          {
            name: 'Ubud',
            lat: -8.5069,
            lng: 115.2625,
            villages: [
              { name: 'Ubud', lat: -8.5079, lng: 115.2635 },
            ],
          },
        ],
      },
      {
        name: 'Buleleng',
        type: 'kabupaten',
        lat: -8.1121,
        lng: 115.0883,
        districts: [
          {
            name: 'Buleleng',
            lat: -8.1120,
            lng: 115.0880,
            villages: [{ name: 'Buleleng', lat: -8.1130, lng: 115.0890 }],
          },
        ],
      },
      {
        name: 'Tabanan',
        type: 'kabupaten',
        lat: -8.5414,
        lng: 115.1261,
        districts: [
          {
            name: 'Tabanan',
            lat: -8.5410,
            lng: 115.1260,
            villages: [{ name: 'Tabanan', lat: -8.5420, lng: 115.1270 }],
          },
        ],
      },
    ],
  },

  // ===== NUSA TENGGARA BARAT =====
  {
    name: 'Nusa Tenggara Barat',
    lat: -8.6529,
    lng: 117.3616,
    cities: [
      {
        name: 'Mataram',
        type: 'kota',
        lat: -8.5830,
        lng: 116.1169,
        districts: [
          {
            name: 'Ampenan',
            lat: -8.5700,
            lng: 116.0700,
            villages: [
              { name: 'Ampenan', lat: -8.5710, lng: 116.0710 },
            ],
          },
          {
            name: 'Mataram',
            lat: -8.5830,
            lng: 116.1170,
            villages: [
              { name: 'Cakranegara', lat: -8.5840, lng: 116.1180 },
            ],
          },
          {
            name: 'Cakranegara',
            lat: -8.5900,
            lng: 116.1200,
            villages: [
              { name: 'Cakranegara', lat: -8.5910, lng: 116.1210 },
            ],
          },
        ],
      },
      {
        name: 'Bima',
        type: 'kota',
        lat: -8.4600,
        lng: 118.7500,
        districts: [
          {
            name: 'Rasanae Timur',
            lat: -8.4600,
            lng: 118.7500,
            villages: [{ name: 'Nae', lat: -8.4610, lng: 118.7510 }],
          },
        ],
      },
      {
        name: 'Lombok',
        type: 'kabupaten',
        lat: -8.6500,
        lng: 116.3000,
        districts: [
          {
            name: 'Aikmel',
            lat: -8.6500,
            lng: 116.3000,
            villages: [{ name: 'Aikmel', lat: -8.6510, lng: 116.3010 }],
          },
        ],
      },
      {
        name: 'Sumbawa',
        type: 'kabupaten',
        lat: -8.4900,
        lng: 117.4200,
        districts: [
          {
            name: 'Sumbawa',
            lat: -8.4900,
            lng: 117.4200,
            villages: [{ name: 'Sumbawa', lat: -8.4910, lng: 117.4210 }],
          },
        ],
      },
    ],
  },

  // ===== NUSA TENGGARA TIMUR =====
  {
    name: 'Nusa Tenggara Timur',
    lat: -8.6574,
    lng: 121.0794,
    cities: [
      {
        name: 'Kupang',
        type: 'kota',
        lat: -10.1772,
        lng: 123.6070,
        districts: [
          {
            name: 'Kota Raja',
            lat: -10.1770,
            lng: 123.6070,
            villages: [
              { name: 'Oebobo', lat: -10.1780, lng: 123.6080 },
            ],
          },
          {
            name: 'Kelapa Lima',
            lat: -10.1650,
            lng: 123.6150,
            villages: [
              { name: 'Wair클라스', lat: -10.1660, lng: 123.6160 },
            ],
          },
        ],
      },
      {
        name: 'Ende',
        type: 'kabupaten',
        lat: -8.8431,
        lng: 121.6621,
        districts: [
          {
            name: 'Ende',
            lat: -8.8430,
            lng: 121.6620,
            villages: [{ name: 'Ende', lat: -8.8440, lng: 121.6630 }],
          },
        ],
      },
      {
        name: 'Manggarai Timur',
        type: 'kabupaten',
        lat: -8.6500,
        lng: 120.5500,
        districts: [
          {
            name: 'Borong',
            lat: -8.6500,
            lng: 120.5500,
            villages: [{ name: 'Borong', lat: -8.6510, lng: 120.5510 }],
          },
        ],
      },
    ],
  },

  // ===== KALIMANTAN BARAT =====
  {
    name: 'Kalimantan Barat',
    lat: -0.2787,
    lng: 111.4753,
    cities: [
      {
        name: 'Pontianak',
        type: 'kota',
        lat: -0.0263,
        lng: 109.3425,
        districts: [
          {
            name: 'Pontianak Kota',
            lat: -0.0260,
            lng: 109.3430,
            villages: [
              { name: 'Sungai Bangkong', lat: -0.0270, lng: 109.3440 },
            ],
          },
          {
            name: 'Pontianak Selatan',
            lat: -0.0400,
            lng: 109.3400,
            villages: [
              { name: 'Bansir Laut', lat: -0.0410, lng: 109.3410 },
            ],
          },
          {
            name: 'Pontianak Timur',
            lat: -0.0200,
            lng: 109.3600,
            villages: [
              { name: 'Sungai Jawai', lat: -0.0210, lng: 109.3610 },
            ],
          },
          {
            name: 'Pontianak Barat',
            lat: -0.0300,
            lng: 109.3200,
            villages: [
              { name: 'Akadia', lat: -0.0310, lng: 109.3210 },
            ],
          },
          {
            name: 'Pontianak Utara',
            lat: -0.0100,
            lng: 109.3300,
            villages: [
              { name: 'Sungai Ambawang', lat: -0.0110, lng: 109.3310 },
            ],
          },
        ],
      },
      {
        name: 'Singkawang',
        type: 'kota',
        lat: 0.9058,
        lng: 108.9867,
        districts: [
          {
            name: 'Singkawang Tengah',
            lat: 0.9060,
            lng: 108.9870,
            villages: [{ name: 'Bhakti Mulya', lat: 0.9070, lng: 108.9880 }],
          },
        ],
      },
    ],
  },

  // ===== KALIMANTAN TENGAH =====
  {
    name: 'Kalimantan Tengah',
    lat: -1.6815,
    lng: 113.3824,
    cities: [
      {
        name: 'Palangka Raya',
        type: 'kota',
        lat: -2.2071,
        lng: 113.9213,
        districts: [
          {
            name: 'Palangka Raya',
            lat: -2.2070,
            lng: 113.9210,
            villages: [
              { name: 'Menteng', lat: -2.2080, lng: 113.9220 },
            ],
          },
        ],
      },
    ],
  },

  // ===== KALIMANTAN SELATAN =====
  {
    name: 'Kalimantan Selatan',
    lat: -3.0926,
    lng: 115.2838,
    cities: [
      {
        name: 'Banjarmasin',
        type: 'kota',
        lat: -3.3186,
        lng: 114.5944,
        districts: [
          {
            name: 'Banjarmasin Tengah',
            lat: -3.3190,
            lng: 114.5940,
            villages: [
              { name: 'Kertak Hanyar', lat: -3.3200, lng: 114.5950 },
            ],
          },
          {
            name: 'Banjarmasin Utara',
            lat: -3.3000,
            lng: 114.5900,
            villages: [
              { name: 'Sungai Andai', lat: -3.3010, lng: 114.5910 },
            ],
          },
          {
            name: 'Banjarmasin Selatan',
            lat: -3.3400,
            lng: 114.5950,
            villages: [
              { name: 'Murung Raya', lat: -3.3410, lng: 114.5960 },
            ],
          },
        ],
      },
      {
        name: 'Banjarbaru',
        type: 'kota',
        lat: -3.4427,
        lng: 114.8300,
        districts: [
          {
            name: 'Banjarbaru Utara',
            lat: -3.4430,
            lng: 114.8300,
            villages: [{ name: 'Komet', lat: -3.4440, lng: 114.8310 }],
          },
        ],
      },
    ],
  },

  // ===== KALIMANTAN TIMUR =====
  {
    name: 'Kalimantan Timur',
    lat: 1.6408,
    lng: 116.4194,
    cities: [
      {
        name: 'Samarinda',
        type: 'kota',
        lat: -0.4948,
        lng: 117.1436,
        districts: [
          {
            name: 'Samarinda Ilir',
            lat: -0.4950,
            lng: 117.1440,
            villages: [
              { name: 'Sungai Dama', lat: -0.4960, lng: 117.1450 },
            ],
          },
          {
            name: 'Samarinda Utara',
            lat: -0.4700,
            lng: 117.1400,
            villages: [
              { name: 'Sungai Pinang', lat: -0.4710, lng: 117.1410 },
            ],
          },
          {
            name: 'Sungai Kunjang',
            lat: -0.5100,
            lng: 117.1200,
            villages: [
              { name: 'Karang Asam', lat: -0.5110, lng: 117.1210 },
            ],
          },
        ],
      },
      {
        name: 'Balikpapan',
        type: 'kota',
        lat: -1.2654,
        lng: 116.8311,
        districts: [
          {
            name: 'Balikpapan Selatan',
            lat: -1.2660,
            lng: 116.8310,
            villages: [
              { name: 'Sepinggan', lat: -1.2670, lng: 116.8320 },
            ],
          },
          {
            name: 'Balikpapan Utara',
            lat: -1.2400,
            lng: 116.8300,
            villages: [
              { name: 'Batu Ampar', lat: -1.2410, lng: 116.8310 },
            ],
          },
          {
            name: 'Balikpapan Tengah',
            lat: -1.2550,
            lng: 116.8350,
            villages: [
              { name: 'Gunung Samarinda', lat: -1.2560, lng: 116.8360 },
            ],
          },
        ],
      },
      {
        name: 'Bontang',
        type: 'kota',
        lat: 0.1683,
        lng: 117.4797,
        districts: [
          {
            name: 'Bontang Utara',
            lat: 0.1680,
            lng: 117.4800,
            villages: [{ name: 'Bontang', lat: 0.1690, lng: 117.4810 }],
          },
        ],
      },
    ],
  },

  // ===== KALIMANTAN UTARA =====
  {
    name: 'Kalimantan Utara',
    lat: 1.6363,
    lng: 116.4194,
    cities: [
      {
        name: 'Tarakan',
        type: 'kota',
        lat: 3.3000,
        lng: 117.5900,
        districts: [
          {
            name: 'Tarakan Barat',
            lat: 3.3000,
            lng: 117.5900,
            villages: [{ name: 'Tarakan Barat', lat: 3.3010, lng: 117.5910 }],
          },
        ],
      },
    ],
  },

  // ===== SULAWESI UTARA =====
  {
    name: 'Sulawesi Utara',
    lat: 0.6247,
    lng: 123.9750,
    cities: [
      {
        name: 'Manado',
        type: 'kota',
        lat: 1.4748,
        lng: 124.8421,
        districts: [
          {
            name: 'Wanea',
            lat: 1.4750,
            lng: 124.8420,
            villages: [
              { name: 'Tuminting', lat: 1.4760, lng: 124.8430 },
            ],
          },
          {
            name: 'Tikala',
            lat: 1.4900,
            lng: 124.8300,
            villages: [
              { name: 'Tikala', lat: 1.4910, lng: 124.8310 },
            ],
          },
          {
            name: 'Mapanget',
            lat: 1.5200,
            lng: 124.8500,
            villages: [
              { name: 'Mapanget', lat: 1.5210, lng: 124.8510 },
            ],
          },
        ],
      },
      {
        name: 'Bitung',
        type: 'kota',
        lat: 1.4471,
        lng: 125.1969,
        districts: [
          {
            name: 'Bitung Utara',
            lat: 1.4470,
            lng: 125.1970,
            villages: [{ name: 'Bitung', lat: 1.4480, lng: 125.1980 }],
          },
        ],
      },
    ],
  },

  // ===== SULAWESI TENGAH =====
  {
    name: 'Sulawesi Tengah',
    lat: 1.4300,
    lng: 121.4456,
    cities: [
      {
        name: 'Palu',
        type: 'kota',
        lat: -0.8917,
        lng: 119.8707,
        districts: [
          {
            name: 'Palu Timur',
            lat: -0.8920,
            lng: 119.8710,
            villages: [{ name: 'Lere', lat: -0.8930, lng: 119.8720 }],
          },
          {
            name: 'Palu Barat',
            lat: -0.8950,
            lng: 119.8500,
            villages: [{ name: 'Uwempulu', lat: -0.8960, lng: 119.8510 }],
          },
        ],
      },
    ],
  },

  // ===== SULAWESI SELATAN =====
  {
    name: 'Sulawesi Selatan',
    lat: -3.6688,
    lng: 119.9741,
    cities: [
      {
        name: 'Makassar',
        type: 'kota',
        lat: -5.1477,
        lng: 119.4327,
        districts: [
          {
            name: 'Panakkukang',
            lat: -5.1480,
            lng: 119.4330,
            villages: [
              { name: 'Pandang-Pandang', lat: -5.1490, lng: 119.4340 },
              { name: 'Masale', lat: -5.1470, lng: 119.4320 },
            ],
          },
          {
            name: 'Tamalanrea',
            lat: -5.1200,
            lng: 119.4500,
            villages: [
              { name: 'Tamalanrea', lat: -5.1210, lng: 119.4510 },
            ],
          },
          {
            name: 'Bontomannannu',
            lat: -5.1600,
            lng: 119.4200,
            villages: [
              { name: 'Bontomannannu', lat: -5.1610, lng: 119.4210 },
            ],
          },
          {
            name: 'Makassar',
            lat: -5.1300,
            lng: 119.4300,
            villages: [
              { name: 'Losari', lat: -5.1310, lng: 119.4310 },
            ],
          },
          {
            name: 'Rappocini',
            lat: -5.1600,
            lng: 119.4400,
            villages: [
              { name: 'Rappocini', lat: -5.1610, lng: 119.4410 },
            ],
          },
          {
            name: 'Manggala',
            lat: -5.1500,
            lng: 119.4100,
            villages: [
              { name: 'Manggala', lat: -5.1510, lng: 119.4110 },
            ],
          },
        ],
      },
      {
        name: 'Parepare',
        type: 'kota',
        lat: -4.0171,
        lng: 119.6256,
        districts: [
          {
            name: 'Ujung',
            lat: -4.0170,
            lng: 119.6260,
            villages: [{ name: 'Ujung', lat: -4.0180, lng: 119.6270 }],
          },
        ],
      },
      {
        name: 'Palopo',
        type: 'kota',
        lat: -2.9950,
        lng: 120.1941,
        districts: [
          {
            name: 'Waraputri',
            lat: -2.9950,
            lng: 120.1940,
            villages: [{ name: 'Waraputri', lat: -2.9960, lng: 120.1950 }],
          },
        ],
      },
    ],
  },

  // ===== SULAWESI TENGGARA =====
  {
    name: 'Sulawesi Tenggara',
    lat: -4.1449,
    lng: 122.1748,
    cities: [
      {
        name: 'Kendari',
        type: 'kota',
        lat: -3.9984,
        lng: 122.5132,
        districts: [
          {
            name: 'Kendari',
            lat: -3.9980,
            lng: 122.5130,
            villages: [
              { name: 'Kandai', lat: -3.9990, lng: 122.5140 },
            ],
          },
          {
            name: 'Kendari Barat',
            lat: -3.9900,
            lng: 122.5000,
            villages: [
              { name: 'Benu-Benua', lat: -3.9910, lng: 122.5010 },
            ],
          },
        ],
      },
      {
        name: 'Bau-Bau',
        type: 'kota',
        lat: -5.4670,
        lng: 122.6043,
        districts: [
          {
            name: 'Betoambari',
            lat: -5.4670,
            lng: 122.6040,
            villages: [{ name: 'Betoambari', lat: -5.4680, lng: 122.6050 }],
          },
        ],
      },
    ],
  },

  // ===== GORONTALO =====
  {
    name: 'Gorontalo',
    lat: 0.5435,
    lng: 123.0568,
    cities: [
      {
        name: 'Gorontalo',
        type: 'kota',
        lat: 0.5400,
        lng: 123.0600,
        districts: [
          {
            name: 'Kota Utara',
            lat: 0.5410,
            lng: 123.0610,
            villages: [{ name: 'Kota Utara', lat: 0.5420, lng: 123.0620 }],
          },
        ],
      },
    ],
  },

  // ===== MALUKU =====
  {
    name: 'Maluku',
    lat: -3.2384,
    lng: 130.1453,
    cities: [
      {
        name: 'Ambon',
        type: 'kota',
        lat: -3.6954,
        lng: 128.1814,
        districts: [
          {
            name: 'Leitimur Selatan',
            lat: -3.6960,
            lng: 128.1810,
            villages: [{ name: 'Hative Kecil', lat: -3.6970, lng: 128.1820 }],
          },
          {
            name: 'Sirimau',
            lat: -3.6950,
            lng: 128.1800,
            villages: [{ name: 'Karpan', lat: -3.6960, lng: 128.1810 }],
          },
        ],
      },
    ],
  },

  // ===== MALUKU UTARA =====
  {
    name: 'Maluku Utara',
    lat: 1.5710,
    lng: 127.8088,
    cities: [
      {
        name: 'Ternate',
        type: 'kota',
        lat: 0.7833,
        lng: 127.3833,
        districts: [
          {
            name: 'Kota Ternate',
            lat: 0.7830,
            lng: 127.3830,
            villages: [{ name: 'Sulamadaha', lat: 0.7840, lng: 127.3840 }],
          },
        ],
      },
      {
        name: 'Tidore Kepulauan',
        type: 'kota',
        lat: 0.6833,
        lng: 127.4167,
        districts: [
          {
            name: 'Tidore',
            lat: 0.6830,
            lng: 127.4170,
            villages: [{ name: 'Tidore', lat: 0.6840, lng: 127.4180 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA =====
  {
    name: 'Papua',
    lat: -4.2699,
    lng: 138.0804,
    cities: [
      {
        name: 'Jayapura',
        type: 'kota',
        lat: -2.5916,
        lng: 140.6690,
        districts: [
          {
            name: 'Jayapura Utara',
            lat: -2.5920,
            lng: 140.6690,
            villages: [{ name: 'Hamadi', lat: -2.5930, lng: 140.6700 }],
          },
          {
            name: 'Jayapura Selatan',
            lat: -2.6000,
            lng: 140.6700,
            villages: [{ name: 'Entrop', lat: -2.6010, lng: 140.6710 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA BARAT =====
  {
    name: 'Papua Barat',
    lat: -1.3361,
    lng: 133.1747,
    cities: [
      {
        name: 'Manokwari',
        type: 'kabupaten',
        lat: -0.8615,
        lng: 134.0620,
        districts: [
          {
            name: 'Manokwari',
            lat: -0.8620,
            lng: 134.0620,
            villages: [{ name: 'Manokwari', lat: -0.8630, lng: 134.0630 }],
          },
        ],
      },
      {
        name: 'Sorong',
        type: 'kota',
        lat: -0.8800,
        lng: 131.2500,
        districts: [
          {
            name: 'Sorong',
            lat: -0.8800,
            lng: 131.2500,
            villages: [{ name: 'Sorong', lat: -0.8810, lng: 131.2510 }],
          },
        ],
      },
    ],
  },

  // ===== JAMBI (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== BANGKA BELITUNG =====
  {
    name: 'Kepulauan Bangka Belitung',
    lat: -2.7411,
    lng: 106.4406,
    cities: [
      {
        name: 'Pangkalpinang',
        type: 'kota',
        lat: -2.1290,
        lng: 106.1140,
        districts: [
          {
            name: 'Pangkalpinang',
            lat: -2.1290,
            lng: 106.1140,
            villages: [{ name: 'Semabung', lat: -2.1300, lng: 106.1150 }],
          },
        ],
      },
    ],
  },

  // ===== BANTEN (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== KEPULAUAN RIAU =====
  {
    name: 'Kepulauan Riau',
    lat: 3.9457,
    lng: 108.1429,
    cities: [
      {
        name: 'Tanjung Pinang',
        type: 'kota',
        lat: 0.9193,
        lng: 104.4513,
        districts: [
          {
            name: 'Tanjung Pinang Kota',
            lat: 0.9190,
            lng: 104.4510,
            villages: [{ name: 'Kota Lama', lat: 0.9200, lng: 104.4520 }],
          },
        ],
      },
      {
        name: 'Batam',
        type: 'kota',
        lat: 1.0456,
        lng: 104.0305,
        districts: [
          {
            name: 'Batam Kota',
            lat: 1.0460,
            lng: 104.0310,
            villages: [
              { name: 'Belian', lat: 1.0470, lng: 104.0320 },
            ],
          },
          {
            name: 'Lubuk Baja',
            lat: 1.0400,
            lng: 104.0200,
            villages: [
              { name: 'Lubuk Baja', lat: 1.0410, lng: 104.0210 },
            ],
          },
          {
            name: 'Sekupang',
            lat: 1.0200,
            lng: 103.9900,
            villages: [
              { name: 'Sekupang', lat: 1.0210, lng: 103.9910 },
            ],
          },
        ],
      },
      {
        name: 'Tanjung Balai',
        type: 'kota',
        lat: 2.9500,
        lng: 104.1000,
        districts: [
          {
            name: 'Tanjung Balai Utara',
            lat: 2.9510,
            lng: 104.1010,
            villages: [{ name: 'Tanjung Balai', lat: 2.9520, lng: 104.1020 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA SELATAN =====
  {
    name: 'Papua Selatan',
    lat: -6.4000,
    lng: 139.5000,
    cities: [
      {
        name: 'Merauke',
        type: 'kabupaten',
        lat: -8.4963,
        lng: 140.3960,
        districts: [
          {
            name: 'Merauke',
            lat: -8.4960,
            lng: 140.3960,
            villages: [{ name: 'Merauke', lat: -8.4970, lng: 140.3970 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA TENGAH =====
  {
    name: 'Papua Tengah',
    lat: -3.8000,
    lng: 137.5000,
    cities: [
      {
        name: 'Nabire',
        type: 'kabupaten',
        lat: -3.3600,
        lng: 135.4900,
        districts: [
          {
            name: 'Nabire',
            lat: -3.3600,
            lng: 135.4900,
            villages: [{ name: 'Nabire', lat: -3.3610, lng: 135.4910 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA PEGUNUNGAN =====
  {
    name: 'Papua Pegunungan',
    lat: -4.5000,
    lng: 138.5000,
    cities: [
      {
        name: 'Wamena',
        type: 'kabupaten',
        lat: -4.0000,
        lng: 138.9500,
        districts: [
          {
            name: 'Wamena',
            lat: -4.0000,
            lng: 138.9500,
            villages: [{ name: 'Wamena', lat: -4.0010, lng: 138.9510 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA BARAT DAYA =====
  {
    name: 'Papua Barat Daya',
    lat: -1.0000,
    lng: 131.5000,
    cities: [
      {
        name: 'Sorong',
        type: 'kota',
        lat: -0.8800,
        lng: 131.2500,
        districts: [
          {
            name: 'Sorong',
            lat: -0.8800,
            lng: 131.2500,
            villages: [{ name: 'Sorong', lat: -0.8810, lng: 131.2510 }],
          },
        ],
      },
    ],
  },

  // ===== PAPUA BARAT =====
  // Sudah ditambahkan di atas

  // ===== PAPUA TENGAH =====
  // Sudah ditambahkan di atas

  // ===== PAPUA SELATAN =====
  // Sudah ditambahkan di atas

  // ===== PAPUA PEGUNUNGAN =====
  // Sudah ditambahkan di atas

  // ===== KALIMANTAN TENGAH (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== NTT (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== MALUKU (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== SUMATERA UTARA (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== JATENG (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== DIY (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== JATIM (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== BALI (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== NTB (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== BENGKULU (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== LAMPUNG (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== SUMSEL (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== BABEL (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== KEPRI (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== RIAU (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== SUMBAR (Lengkap) =====
  // Sudah ditambahkan di atas

  // ===== ACEH (Lengkap) =====
  // Sudah ditambahkan di atas
];

// Fungsi untuk mencari lokasi berdasarkan teks alamat
// Normalisasi query: hapus prefix umum seperti "kecamatan", "kota", "kabupaten", "provinsi", "desa", "kelurahan"
function normalizeQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(kec\.?|kecamatan)\b/g, '')
    .replace(/\b(kota|kab\.?|kabupaten)\b/g, '')
    .replace(/\b(prov\.?|provinsi)\b/g, '')
    .replace(/\b(des\.?|desa|kel\.?|kelurahan)\b/g, '')
    .replace(/\b(rt|rw)\s*\d+[a-z]?\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cek apakah nama cocok dengan query (case-insensitive, bisa parsial)
function nameMatches(name: string, query: string): boolean {
  const lower = name.toLowerCase();
  const lowerQ = query.toLowerCase();
  // Exact match
  if (lowerQ.includes(lower)) return true;
  // Query contains name
  if (lowerQ.includes(lower)) return true;
  // Name contains query
  if (lower.includes(lowerQ)) return true;
  // Partial word match - cek setiap kata di query
  const words = lowerQ.split(/\s+/);
  for (const word of words) {
    if (word.length >= 3 && lower.includes(word)) return true;
  }
  return false;
}

export function searchLocation(query: string): {
  province: string | null;
  city: string | null;
  cityType: 'kota' | 'kabupaten' | null;
  district: string | null;
  village: string | null;
  lat: number | null;
  lng: number | null;
  specificity: 'village' | 'district' | 'city' | 'province' | null;
} {
  const normalized = normalizeQuery(query);
  
  let bestMatch = {
    province: null as string | null,
    city: null as string | null,
    cityType: null as 'kota' | 'kabupaten' | null,
    district: null as string | null,
    village: null as string | null,
    lat: null as number | null,
    lng: null as number | null,
    specificity: null as 'village' | 'district' | 'city' | 'province' | null,
  };

  for (const province of INDONESIA_ADMIN) {
    const provinceMatch = nameMatches(province.name, normalized);
    
    for (const city of province.cities) {
      const cityMatch = nameMatches(city.name, normalized);
      
      for (const district of city.districts) {
        const districtMatch = nameMatches(district.name, normalized);
        
        for (const village of district.villages) {
          const villageMatch = nameMatches(village.name, normalized);
          
          if (villageMatch) {
            bestMatch = {
              province: province.name,
              city: city.name,
              cityType: city.type,
              district: district.name,
              village: village.name,
              lat: village.lat,
              lng: village.lng,
              specificity: 'village',
            };
          } else if (districtMatch && bestMatch.specificity !== 'village') {
            bestMatch = {
              province: province.name,
              city: city.name,
              cityType: city.type,
              district: district.name,
              village: null,
              lat: district.lat,
              lng: district.lng,
              specificity: 'district',
            };
          } else if (cityMatch && (bestMatch.specificity === null || bestMatch.specificity === 'province')) {
            bestMatch = {
              province: province.name,
              city: city.name,
              cityType: city.type,
              district: null,
              village: null,
              lat: city.lat,
              lng: city.lng,
              specificity: 'city',
            };
          }
        }
        
        if (districtMatch && bestMatch.specificity !== 'village') {
          if (!bestMatch.district || bestMatch.specificity === 'city' || bestMatch.specificity === 'province') {
            bestMatch = {
              province: province.name,
              city: city.name,
              cityType: city.type,
              district: district.name,
              village: null,
              lat: district.lat,
              lng: district.lng,
              specificity: 'district',
            };
          }
        }
      }
      
      if (cityMatch && (bestMatch.specificity === null || bestMatch.specificity === 'province')) {
        bestMatch = {
          province: province.name,
          city: city.name,
          cityType: city.type,
          district: null,
          village: null,
          lat: city.lat,
          lng: city.lng,
          specificity: 'city',
        };
      }
    }
    
    if (provinceMatch && bestMatch.specificity === null) {
      bestMatch = {
        province: province.name,
        city: null,
        cityType: null,
        district: null,
        village: null,
        lat: province.lat,
        lng: province.lng,
        specificity: 'province',
      };
    }
  }

  return bestMatch;
}

// Fungsi untuk menghitung jarak haversine
export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Radius bumi dalam km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}

// Fungsi untuk menghitung ongkir berdasarkan lokasi administrasi
export function calculateShippingCost(address: string): {
  cost: number;
  distance: number | null;
  estimatedTime: string;
  location: ReturnType<typeof searchLocation>;
} {
  const location = searchLocation(address);
  
  if (!location.lat || !location.lng) {
    return {
      cost: 0,
      distance: null,
      estimatedTime: '-',
      location,
    };
  }

  const distanceKm = haversineDistance(STORE_LAT, STORE_LNG, location.lat, location.lng);

  // Tarif ongkir
  const BASE_RATE = 5000;
  const PER_KM_RATE = 1500;
  const MINIMUM_FEE = 5000;

  let cost: number;
  let estimatedTime: string;

  if (distanceKm <= 5) {
    cost = BASE_RATE;
    estimatedTime = '15-30 menit';
  } else if (distanceKm <= 15) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '30-60 menit';
  } else if (distanceKm <= 50) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '1-3 jam';
  } else if (distanceKm <= 200) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '1-2 hari';
  } else {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '2-5 hari';
  }

  // Bulatkan ke ribuan terdekat
  cost = Math.max(MINIMUM_FEE, Math.round(cost / 1000) * 1000);

  return {
    cost,
    distance: Math.round(distanceKm * 10) / 10,
    estimatedTime,
    location,
  };
}

// Format ongkir ke rupiah
export function formatShippingCost(cost: number): string {
  return `Rp ${cost.toLocaleString('id-ID')}`;
}

// Label untuk opsi pengiriman
export const SHIPPING_OPTIONS = {
  PICKUP: 'pickup',
  DELIVERY: 'delivery',
} as const;

export type ShippingOption = typeof SHIPPING_OPTIONS[keyof typeof SHIPPING_OPTIONS];
