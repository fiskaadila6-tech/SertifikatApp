// =====================================================
// KONFIGURASI: isi alamat kontrak setelah deploy di Remix
// =====================================================
const CONTRACT_ADDRESS = "ISI_ALAMAT_KONTRAK_DI_SINI";

// ABI (format human-readable, didukung ethers v6)
const ABI = [
  "function admin() view returns (address)",
  "function adalahPenerbit(address) view returns (bool)",
  "function jumlahSertifikat() view returns (uint256)",
  "function getSertifikat(uint256 id) view returns (uint256 id, address penerbit, address pemilik, string namaPenerima, string judul, bool dicabut)",
  "function tambahPenerbit(address penerbit)",
  "function hapusPenerbit(address penerbit)",
  "function terbitkan(address pemilik, string namaPenerima, string judul) returns (uint256)",
  "function edit(uint256 id, string namaPenerima, string judul)",
  "function cabut(uint256 id)"
];

const NAMA_DOMPET = { rabby: "Rabby Wallet", metamask: "MetaMask" };
const LABEL_AWAL = {
  rabby: "🐰 Hubungkan Rabby Wallet",
  metamask: "🦊 Hubungkan MetaMask"
};

let provider, signer, kontrak, akun;
let adalahAdmin = false;
let adalahPenerbit = false;
let idEdit = null; // null = mode terbitkan baru, angka = mode edit

const $ = (id) => document.getElementById(id);

// ---------- Pesan di kotak bawah ----------
function tampilPesan(teks, jenis = "info") {
  const el = $("pesan");
  el.textContent = teks;
  el.className = "pesan" + (jenis === "galat" ? " galat" : jenis === "sukses" ? " sukses" : "");
}

function pesanGalat(e) {
  return e.reason || e.shortMessage || (e.info && e.info.error && e.info.error.message) || e.message || "Terjadi kesalahan";
}

// ---------- Deteksi dompet (EIP-6963) ----------
const dompetTersedia = {};

window.addEventListener("eip6963:announceProvider", (e) => {
  const { info, provider: p } = e.detail;
  if (info.rdns === "io.metamask") dompetTersedia.metamask = p;
  else if (info.rdns === "io.rabby") dompetTersedia.rabby = p;
});
window.dispatchEvent(new Event("eip6963:requestProvider"));

function cariProvider(jenis) {
  if (dompetTersedia[jenis]) return dompetTersedia[jenis];

  const semua = window.ethereum && window.ethereum.providers ? window.ethereum.providers : window.ethereum ? [window.ethereum] : [];
  return semua.find((p) =>
    jenis === "rabby" ? p.isRabby : p.isMetaMask && !p.isRabby && !p.isBraveWallet
  );
}

// ---------- Koneksi ----------
async function hubungkan(jenis) {
  const nama = NAMA_DOMPET[jenis];
  const eth = cariProvider(jenis);

  if (!eth) return tampilPesan(nama + " tidak terdeteksi. Pasang ekstensinya terlebih dahulu.", "galat");
  if (!ethers.isAddress(CONTRACT_ADDRESS)) return tampilPesan("Alamat kontrak belum diisi di app.js.", "galat");

  try {
    provider = new ethers.BrowserProvider(eth);
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    akun = await signer.getAddress();
    kontrak = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

    Object.keys(NAMA_DOMPET).forEach((j) => {
      const tombol = $(j === "rabby" ? "btnRabby" : "btnMetamask");
      tombol.textContent = LABEL_AWAL[j];
      tombol.classList.remove("terhubung");
    });
    const aktif = $(jenis === "rabby" ? "btnRabby" : "btnMetamask");
    aktif.textContent = (jenis === "rabby" ? "🐰 " : "🦊 ") + nama + " Terhubung";
    aktif.classList.add("terhubung");

    $("infoAkun").textContent = "Terhubung via " + nama + ": " + akun;
    $("bagianCek").hidden = false;
    $("bagianDaftar").hidden = false;

    eth.on("accountsChanged", () => window.location.reload());
    eth.on("chainChanged", () => window.location.reload());

    await muatData();
    tampilPesan("Masukkan nomor sertifikat untuk memeriksa keasliannya, atau kelola sertifikat Anda di bawah.");
  } catch (e) {
    tampilPesan(pesanGalat(e), "galat");
  }
}

// ---------- Peran pengguna ----------
async function perbaruiPeran() {
  const alamatAdmin = await kontrak.admin();
  adalahAdmin = alamatAdmin.toLowerCase() === akun.toLowerCase();
  adalahPenerbit = await kontrak.adalahPenerbit(akun);

  let peran = "Pengguna";
  if (adalahAdmin && adalahPenerbit) peran = "Admin & Penerbit";
  else if (adalahPenerbit) peran = "Penerbit";
  $("infoPeran").textContent = "Peran Anda: " + peran;

  $("bagianAdmin").hidden = !adalahAdmin;
  $("bagianTerbit").hidden = !adalahPenerbit;
}

// ---------- Memuat data dari blockchain ----------
async function ambilSertifikat(id) {
  const s = await kontrak.getSertifikat(id);
  return {
    id: Number(s[0]),
    penerbit: s[1],
    pemilik: s[2],
    namaPenerima: s[3],
    judul: s[4],
    dicabut: s[5]
  };
}

async function muatData() {
  try {
    await perbaruiPeran();

    const jumlah = Number(await kontrak.jumlahSertifikat());
    const daftar = [];
    const saya = akun.toLowerCase();

    for (let i = 0; i < jumlah; i++) {
      const s = await ambilSertifikat(i);
      const terkait = adalahAdmin || s.pemilik.toLowerCase() === saya || s.penerbit.toLowerCase() === saya;
      if (terkait) daftar.push(s);
    }

    tampilDaftar(daftar.reverse()); // terbaru di atas
  } catch (e) {
    tampilPesan(pesanGalat(e), "galat");
  }
}

// ---------- Tampilan kartu ----------
function elemen(tag, kelas, teks) {
  const el = document.createElement(tag);
  if (kelas) el.className = kelas;
  if (teks !== undefined) el.textContent = teks; // textContent mencegah XSS
  return el;
}

function buatTombol(teks, kelas, aksi) {
  const t = elemen("button", kelas, teks);
  t.addEventListener("click", aksi);
  return t;
}

function singkat(alamat) {
  return alamat.slice(0, 6) + "..." + alamat.slice(-4);
}

function buatKartu(s, denganAksi) {
  const saya = akun.toLowerCase();
  const kartu = elemen("article", "kartu" + (s.dicabut ? " dicabut" : ""));

  kartu.append(
    elemen("div", "nomor", "#" + s.id),
    elemen("h3", "", s.judul),
    elemen("span", "lencana " + (s.dicabut ? "dicabut" : "valid"), s.dicabut ? "Dicabut" : "Valid"),
    elemen("div", "nama", "Penerima: " + s.namaPenerima),
    elemen("div", "redup", "Pemilik: " + singkat(s.pemilik) + (s.pemilik.toLowerCase() === saya ? " (Anda)" : "")),
    elemen("div", "redup", "Penerbit: " + singkat(s.penerbit) + (s.penerbit.toLowerCase() === saya ? " (Anda)" : ""))
  );

  if (denganAksi && !s.dicabut) {
    const penerbitAsli = s.penerbit.toLowerCase() === saya && adalahPenerbit;
    const aksi = elemen("div", "aksi");
    if (penerbitAsli) aksi.appendChild(buatTombol("Edit", "btn-edit", () => mulaiEdit(s)));
    if (penerbitAsli || adalahAdmin) aksi.appendChild(buatTombol("Cabut", "btn-cabut", () => cabut(s)));
    if (aksi.children.length > 0) kartu.appendChild(aksi);
  }
  return kartu;
}

function tampilDaftar(daftar) {
  const wadah = $("daftarSertifikat");
  wadah.innerHTML = "";
  $("kosong").hidden = daftar.length > 0;
  daftar.forEach((s) => wadah.appendChild(buatKartu(s, true)));
}

// ---------- Cek keaslian (untuk semua pengguna) ----------
async function cekSertifikat() {
  const nilai = $("inputCek").value.trim();
  const hasil = $("hasilCek");
  hasil.innerHTML = "";

  if (!/^\d+$/.test(nilai)) return tampilPesan("Masukkan nomor sertifikat berupa angka.", "galat");

  try {
    const jumlah = Number(await kontrak.jumlahSertifikat());
    if (Number(nilai) >= jumlah) {
      return tampilPesan("Sertifikat nomor " + nilai + " tidak ditemukan di blockchain.", "galat");
    }

    const s = await ambilSertifikat(Number(nilai));
    hasil.append(
      elemen("div", "banner " + (s.dicabut ? "dicabut" : "valid"), s.dicabut ? "❌ Sertifikat DICABUT" : "✅ Sertifikat VALID dan asli"),
      buatKartu(s, false)
    );
    tampilPesan("Pemeriksaan selesai.", "sukses");
  } catch (e) {
    tampilPesan(pesanGalat(e), "galat");
  }
}

// ---------- Kirim transaksi ----------
async function kirimTransaksi(aksi, pesanSukses) {
  try {
    tampilPesan("Menunggu konfirmasi di dompet Anda...");
    const tx = await aksi();
    tampilPesan("Transaksi diproses, mohon tunggu...");
    await tx.wait();
    await muatData();
    tampilPesan(pesanSukses, "sukses");
    return true;
  } catch (e) {
    tampilPesan(pesanGalat(e), "galat");
    return false;
  }
}

// ---------- Form terbitkan / edit ----------
function resetForm() {
  idEdit = null;
  $("judulForm").textContent = "Terbitkan Sertifikat Baru";
  $("btnSimpan").textContent = "Terbitkan Sertifikat";
  $("btnBatal").hidden = true;
  $("inputPemilik").disabled = false;
  $("inputPemilik").value = "";
  $("inputNama").value = "";
  $("inputJudul").value = "";
}

function mulaiEdit(s) {
  idEdit = s.id;
  $("judulForm").textContent = "Edit Sertifikat #" + s.id;
  $("btnSimpan").textContent = "Simpan Perubahan";
  $("btnBatal").hidden = false;
  $("inputPemilik").value = s.pemilik;
  $("inputPemilik").disabled = true; // pemilik tidak bisa diganti setelah diterbitkan
  $("inputNama").value = s.namaPenerima;
  $("inputJudul").value = s.judul;
  $("bagianTerbit").scrollIntoView({ behavior: "smooth", block: "center" });
  tampilPesan("Mode edit: ubah nama atau judul, lalu klik Simpan Perubahan.");
}

async function simpanForm() {
  const pemilik = $("inputPemilik").value.trim();
  const nama = $("inputNama").value.trim();
  const judul = $("inputJudul").value.trim();

  if (!nama || !judul) return tampilPesan("Nama penerima dan judul sertifikat wajib diisi.", "galat");

  let berhasil;
  if (idEdit === null) {
    if (!ethers.isAddress(pemilik)) return tampilPesan("Alamat dompet penerima tidak valid.", "galat");
    berhasil = await kirimTransaksi(
      () => kontrak.terbitkan(pemilik, nama, judul),
      "Sertifikat berhasil diterbitkan."
    );
  } else {
    berhasil = await kirimTransaksi(
      () => kontrak.edit(idEdit, nama, judul),
      "Sertifikat berhasil diperbarui."
    );
  }
  if (berhasil) resetForm();
}

function cabut(s) {
  if (!window.confirm("Cabut sertifikat #" + s.id + " (" + s.judul + ")? Sertifikat akan ditandai tidak valid.")) return;
  if (idEdit === s.id) resetForm();
  kirimTransaksi(() => kontrak.cabut(s.id), "Sertifikat berhasil dicabut.");
}

// ---------- Kelola penerbit (admin) ----------
function ubahPenerbit(tambah) {
  const alamat = $("inputPenerbit").value.trim();
  if (!ethers.isAddress(alamat)) return tampilPesan("Alamat dompet penerbit tidak valid.", "galat");

  kirimTransaksi(
    () => (tambah ? kontrak.tambahPenerbit(alamat) : kontrak.hapusPenerbit(alamat)),
    tambah ? "Penerbit berhasil ditambahkan." : "Penerbit berhasil dihapus."
  ).then((ok) => { if (ok) $("inputPenerbit").value = ""; });
}

// ---------- Event listener ----------
$("btnRabby").addEventListener("click", () => hubungkan("rabby"));
$("btnMetamask").addEventListener("click", () => hubungkan("metamask"));
$("btnCek").addEventListener("click", cekSertifikat);
$("btnSimpan").addEventListener("click", simpanForm);
$("btnBatal").addEventListener("click", () => { resetForm(); tampilPesan("Edit dibatalkan."); });
$("btnMuat").addEventListener("click", muatData);
$("btnTambahPenerbit").addEventListener("click", () => ubahPenerbit(true));
$("btnHapusPenerbit").addEventListener("click", () => ubahPenerbit(false));
