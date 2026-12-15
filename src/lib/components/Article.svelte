<script>
  import { app } from '../state.svelte.js';

  const blocks = [
    {
      tag: 'p[01]',
      id: 'patch',
      title: 'Gambar menjadi 196 kotak',
      body: [
        'Gambar 224 × 224 piksel dipotong menjadi kotak 16 × 16. Empat belas ke samping, empat belas ke bawah: 196 patch. Tiap patch berisi 16 × 16 × 3 = 768 angka, tiga kanal warna untuk 256 piksel.',
        'Potongan itu menjadi satuan masukan ViT. Model menerima deretan vektor, tetapi attention kemudian dapat menggabungkan informasi dari seluruh patch. Batas kotak bukan batas objek: satu objek dapat tersebar di banyak patch.',
        'Pada papan, koordinat patch dihitung dari kiri atas. Pilih kotak untuk menjadikannya token sumber, lalu perhatikan bagaimana peta berubah. Memilih patch mengubah tampilan, bukan menjalankan ulang prediksi.'
      ]
    },
    {
      tag: 'p[02]',
      id: 'proyeksi',
      title: 'Dari 768 angka ke vektor 192',
      body: [
        'Satu lapisan linear yang sama dipakai untuk semua patch: 768 angka masuk, 192 angka keluar. Karena bobotnya dipakai bersama dan patch tidak saling tumpang tindih, operasi ini setara konvolusi 16 × 16 dengan langkah 16. Biayanya 147.648 parameter.',
        'Di panel Vektor, potret patch yang dipilih muncul di sebelah vektor proyeksinya. Vektor posisi masih ditambahkan sebelum token memasuki blok pertama. Tiap head kemudian menghitung query, key, dan value dengan bobotnya sendiri.',
        'Proyeksi bukan daftar nama fitur yang dapat langsung dibaca. Setiap komponen adalah kombinasi berbobot dari piksel patch; maknanya dipelajari bersama bagian model lainnya.'
      ]
    },
    {
      tag: 'p[03]',
      id: 'posisi',
      title: 'Token [CLS] dan posisi',
      body: [
        'Self-attention tidak memiliki informasi posisi secara bawaan. ViT menyiapkan satu vektor posisi yang dipelajari untuk tiap slot, dari 0 sampai 196, lalu menjumlahkannya dengan token. Dengan begitu, representasi patch juga membawa informasi tentang letaknya.',
        'Token [CLS] menempati slot 0. Ia bukan bagian dari gambar, melainkan vektor yang dipelajari. Lewat attention pada setiap blok, representasinya dapat mengumpulkan informasi dari token lain untuk klasifikasi.'
      ]
    },
    {
      tag: 'p[04]',
      id: 'perhatian',
      title: 'Self-attention tanpa mask',
      body: [
        'Di setiap blok, tiap token diproyeksikan menjadi query, key, dan value. Skor antara token i dan token j adalah hasil kali titik query i dengan key j, dibagi akar 64 (ukuran satu head di model ini), lalu di-softmax sepanjang 197 token. Hasilnya matriks 197 × 197 yang tiap barisnya berjumlah 1.',
        'Tiga head kali dua belas blok berarti 36 matriks per gambar, seluruhnya 1,4 juta bobot. Papan menyimpan semuanya, jadi baris milik patch mana pun bisa diperiksa, bukan hanya baris [CLS] yang dipakai untuk klasifikasi.',
        'Tidak ada mask kausal di sini. Berbeda dari GPT yang membatasi akses ke token masa depan, setiap patch ViT dapat memperhatikan seluruh token pada blok yang sama.',
        'Baris attention dibaca dari token sumber yang dipilih menuju token tujuan. Warna pada gambar menunjukkan bobot relatif antarpatch untuk baris itu; token [CLS] juga mendapat bobot tetapi tidak memiliki kotak gambar. Rata-rata tiga head memudahkan ringkasan, sementara pilihan head terpisah memperlihatkan perbedaannya.'
      ]
    },
    {
      tag: 'p[05]',
      id: 'mlp',
      title: 'MLP mengolah tiap token sendiri',
      body: [
        'Attention memindahkan informasi antarpatch. Setelah itu MLP bekerja pada tiap token secara terpisah: 192 ke 768, aktivasi GELU, lalu kembali ke 192. Tidak ada pertukaran informasi di dalam MLP.',
        'Keluaran attention dan MLP masing-masing ditambahkan kembali ke masukan bagiannya melalui residual connection. LayerNorm dipasang sebelum masing-masing bagian; susunan pre-norm ini membantu kestabilan pelatihan, tetapi tidak menjamin gradien selalu baik.'
      ]
    },
    {
      tag: 'p[06]',
      id: 'prediksi',
      title: 'Dari [CLS] ke 1000 kelas',
      body: [
        'Setelah blok ke-12, hanya token [CLS] yang dibaca. Vektornya dinormalisasi, dikalikan matriks 1000 × 192, menghasilkan 1000 logit, lalu softmax mengubahnya menjadi probabilitas. Kelas dengan probabilitas terbesar adalah jawaban model.',
        'Panel Prediksi menampilkan lima kelas teratas dari keluaran itu. Softmax membagi skor relatif di antara kelas yang tersedia; angka tinggi bukan jaminan jawaban benar, terutama untuk gambar di luar kelas latih.',
        'Mengganti gambar atau mengunggah foto menghasilkan prediksi baru. Mengganti patch, blok, atau head hanya mengganti bagian hasil yang diperiksa, bukan kelas prediksinya.'
      ]
    }
  ];

  const layers = [
    ['Patch embedding', '768 → 192', '147.648'],
    ['Query, key, value', '3 × (192 × 192 + 192)', '111.168'],
    ['Proyeksi attention', '192 × 192 + 192', '37.056'],
    ['MLP', '192 → 768 → 192', '295.872'],
    ['Dua LayerNorm', '2 × 384', '768'],
    ['Total per blok', '', '444.864']
  ];
</script>

<section class="article" id="artikel" aria-labelledby="artikel-title">
  <div class="shell">
    <div class="intro">
      <h2 class="intro__title" id="artikel-title">Penjelasan</h2>
      <div class="prose">
        <p>
          Vision Transformer diperkenalkan Dosovitskiy dan rekan-rekan pada 2020 dengan satu gagasan
          yang terasa janggal saat itu: gambar tidak perlu diproses dengan konvolusi. Cukup potong
          menjadi kotak, perlakukan tiap kotak seperti satu kata dalam kalimat, lalu serahkan
          urusannya kepada mekanisme yang sama dengan yang dipakai model bahasa.
        </p>
        <p>
          Model di papan atas adalah ViT-Tiny dengan 5,7 juta parameter, dilatih pada ImageNet-1k.
          Bobotnya diunduh sekali sebagai 11,4 MB data float16, lalu dijalankan dengan JavaScript
          biasa di peramban Anda. Tidak ada server yang menghitung, dan tidak ada pustaka inferensi
          yang dipakai.
        </p>
        <div class="how">
          <p class="how__label">Cara membaca papan</p>
          <p>
            Pilihan saat ini: {app.token === 0 ? '[CLS]' : `patch baris ${Math.floor((app.token - 1) / 14) + 1}, kolom ${(app.token - 1) % 14 + 1}`}.
            Blok {app.layer + 1}, {app.head === 'all' ? 'rata-rata tiga head' : `head ${app.head + 1}`}.
            <a href="#papan">Ubah pilihan di papan</a>.
          </p>
          <ol>
            <li>Klik satu kotak pada foto untuk memilih patch. Tombol panah bekerja di dalam grid.</li>
            <li>Panel Perhatian: pilih blok 1 sampai 12 dan head 1 sampai 3, atau rata-rata ketiganya.</li>
            <li>Panel Vektor memperlihatkan isi token yang dipilih, panel Prediksi memperlihatkan lima kelas teratas.</li>
          </ol>
        </div>
      </div>
    </div>

    {#each blocks as block (block.tag)}
      <section class="block" id={block.id}>
        <p class="tag">{block.tag}</p>
        <div class="prose">
          <h3>{block.title}</h3>
          {#each block.body as paragraph}
            <p>{paragraph}</p>
          {/each}
          {#if block.id === 'posisi'}
            <p><a href="#papan" onclick={() => { app.token = 0; }}>Lihat perhatian dari [CLS] di papan</a>.</p>
          {:else if block.id === 'perhatian'}
            <p><a href="#papan" onclick={() => { app.layer = 0; app.head = 0; }}>Lihat blok 1, head 1 di papan</a>.</p>
          {/if}
        </div>
      </section>
    {/each}

    <section class="block" id="isi">
      <p class="tag">p[07]</p>
      <div class="prose">
        <h3>Isi model, dihitung dari berkas bobotnya</h3>
        <p>
          Tabel ini bukan perkiraan. Angka diambil dari bentuk tensor di dalam berkas model yang
          dijalankan papan di atas.
        </p>
        <div class="table-wrap">
          <table>
            <caption>Parameter ViT-Tiny (192 dimensi, 12 blok, 3 head)</caption>
            <thead>
              <tr><th scope="col">Komponen</th><th scope="col">Bentuk</th><th scope="col">Parameter</th></tr>
            </thead>
            <tbody>
              {#each layers as row}
                <tr>
                  <th scope="row">{row[0]}</th>
                  <td class="mono">{row[1]}</td>
                  <td class="mono num">{row[2]}</td>
                </tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td class="mono">12 blok + kepala klasifikasi</td>
                <td class="mono num">5.717.416</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>

    <section class="block" id="cnn">
      <p class="tag">p[08]</p>
      <div class="prose">
        <h3>ViT dan CNN</h3>
        <p>
          CNN membawa asumsi bahwa piksel yang berdekatan saling berkaitan. Filter kecil digeser ke
          seluruh gambar; lapisan yang lebih dalam dapat menggabungkan fitur lokal menjadi pola yang
          lebih rumit. Struktur ini memberi bias lokal yang dapat membantu efisiensi data, bukan
          pengetahuan bawaan tentang objek apa yang penting.
        </p>
        <p>
          ViT tetap memiliki struktur lokal saat memotong gambar menjadi patch, tetapi attention
          tidak dibatasi pada patch tetangga. Hubungan jarak jauh dapat muncul sejak blok pertama.
          Kebutuhan data bergantung pada arsitektur dan cara pelatihan, sehingga tidak selalu bisa
          dibandingkan hanya dari nama ViT atau CNN.
        </p>
        <p>
          Untuk melihat sisi CNN, <a href="https://poloclub.github.io/cnn-explainer/">CNN Explainer</a>
          memperlihatkan kernel yang bergerak di atas gambar, hal yang tidak ada di papan ini.
        </p>
      </div>
    </section>

    <section class="block" id="batas">
      <p class="tag">p[09]</p>
      <div class="prose">
        <h3>Batas yang perlu diketahui</h3>
        <p>
          Model ini hanya memilih di antara 1000 kelas ImageNet. Foto di luar kelas tersebut tetap
          mendapat jawaban dari daftar yang tersedia; probabilitas softmax tidak memastikan bahwa
          objek pada foto memang termasuk salah satu kelas itu.
        </p>
        <p>
          Hasil juga dapat berubah karena pemotongan dan pengecilan gambar. Perbandingan kelas yang
          mirip perlu dibaca hati-hati, terutama bila objek terpotong atau menempati bagian kecil foto.
          Gunakan panel Prediksi untuk melihat beberapa kandidat, bukan hanya kelas teratas.
        </p>
        <p>
          Peta perhatian menunjukkan ke mana model memberi bobot, bukan alasan keputusan. Bobot besar
          pada satu patch tidak otomatis berarti patch itu penyebab prediksi. Membaca peta perhatian
          sebagai penjelasan tunggal dapat menyesatkan. Perbandingan antarhead dan antarblok menunjukkan
          distribusi bobot yang berbeda, tetapi tidak membuktikan penyebab suatu prediksi.
        </p>
        <p>
          Resolusi latih juga terikat pada 224 × 224. Untuk ukuran lain, vektor posisi harus
          diinterpolasi dan hasilnya belum tentu setara. Papan ini selalu memotong tengah foto Anda
          ke 224 × 224, jadi bagian tepi gambar bisa hilang.
        </p>
      </div>
    </section>
  </div>
</section>

<style>
  .article {
    margin-top: 72px;
    padding-top: 34px;
    border-top: 1px solid var(--rule-strong);
  }

  .intro {
    display: grid;
    gap: 18px;
  }

  .intro__title {
    font-family: var(--font-serif);
    font-size: 1.75rem;
    font-weight: 500;
    letter-spacing: -0.01em;
  }

  .prose {
    display: grid;
    gap: 14px;
    max-width: 66ch;
    font-family: var(--font-serif);
    font-size: 1.0625rem;
    line-height: 1.68;
  }

  .prose p {
    color: var(--ink);
  }

  .prose a {
    text-decoration-color: var(--rule-strong);
  }

  .prose a:hover {
    text-decoration-color: currentColor;
  }

  .how {
    display: grid;
    gap: 6px;
    margin: 6px 0 10px;
    padding: 14px 16px;
    border-left: 2px solid var(--accent);
    background: var(--surface);
    font-family: var(--font-sans);
    font-size: 0.875rem;
    line-height: 1.55;
  }

  .how__label {
    font-weight: 600;
    font-size: 0.75rem;
    color: var(--accent-ink);
  }

  .how ol {
    margin: 0;
    padding-left: 1.15em;
    display: grid;
    gap: 4px;
    color: var(--ink-2);
  }

  .block {
    display: grid;
    gap: 6px;
    margin-top: 44px;
  }

  .block h3 {
    font-family: var(--font-serif);
    font-size: 1.5rem;
    font-weight: 500;
    line-height: 1.25;
    letter-spacing: -0.01em;
    margin-bottom: 2px;
  }

  .table-wrap {
    overflow-x: auto;
    margin-top: 4px;
  }

  table {
    border-collapse: collapse;
    width: 100%;
    font-family: var(--font-sans);
    font-size: 0.8125rem;
    min-width: 380px;
  }

  caption {
    caption-side: bottom;
    padding-top: 8px;
    font-size: 0.75rem;
    color: var(--ink-2);
    text-align: left;
  }

  th,
  td {
    text-align: left;
    padding: 7px 10px;
    border-bottom: 1px solid var(--rule);
  }

  thead th {
    font-size: 0.6875rem;
    font-weight: 600;
    color: var(--ink-2);
    border-bottom-color: var(--rule-strong);
  }

  tbody th,
  tfoot th {
    font-weight: 400;
  }

  .num {
    text-align: right;
  }

  tfoot th,
  tfoot td {
    border-bottom: 0;
    border-top: 1px solid var(--rule-strong);
    font-weight: 600;
  }

  @media (min-width: 780px) {
    .block {
      grid-template-columns: 88px minmax(0, 1fr);
      align-items: start;
      gap: 0 12px;
    }

    .block .tag {
      padding-top: 0.55rem;
    }
  }
</style>
