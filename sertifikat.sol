// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title SertifikatDigital - Penerbitan dan verifikasi sertifikat berbasis Ethereum
/// @notice Admin menunjuk penerbit resmi. Penerbit menerbitkan sertifikat untuk sebuah
///         alamat dompet. Siapa pun dapat memverifikasi keaslian sertifikat.
contract SertifikatDigital {
    struct Sertifikat {
        uint256 id;
        address penerbit;
        address pemilik;
        string namaPenerima;
        string judul;
        bool dicabut;
    }

    address public admin;
    mapping(address => bool) public adalahPenerbit;

    Sertifikat[] private daftarSertifikat;

    event PenerbitDitambah(address indexed penerbit);
    event PenerbitDihapus(address indexed penerbit);
    event SertifikatDiterbitkan(uint256 indexed id, address indexed penerbit, address indexed pemilik, string judul);
    event SertifikatDiedit(uint256 indexed id, string namaPenerima, string judul);
    event SertifikatDicabut(uint256 indexed id, address indexed olehSiapa);

    modifier hanyaAdmin() {
        require(msg.sender == admin, "Hanya admin");
        _;
    }

    modifier hanyaPenerbit() {
        require(adalahPenerbit[msg.sender], "Hanya penerbit resmi");
        _;
    }

    modifier sertifikatAda(uint256 _id) {
        require(_id < daftarSertifikat.length, "Sertifikat tidak ditemukan");
        _;
    }

    constructor() {
        admin = msg.sender;
        adalahPenerbit[msg.sender] = true; // admin otomatis menjadi penerbit
        emit PenerbitDitambah(msg.sender);
    }

    // ---------- Fungsi Admin ----------

    function tambahPenerbit(address _penerbit) external hanyaAdmin {
        require(_penerbit != address(0), "Alamat tidak valid");
        require(!adalahPenerbit[_penerbit], "Sudah menjadi penerbit");
        adalahPenerbit[_penerbit] = true;
        emit PenerbitDitambah(_penerbit);
    }

    function hapusPenerbit(address _penerbit) external hanyaAdmin {
        require(_penerbit != admin, "Admin tidak bisa dihapus");
        require(adalahPenerbit[_penerbit], "Bukan penerbit");
        adalahPenerbit[_penerbit] = false;
        emit PenerbitDihapus(_penerbit);
    }

    // ---------- Fungsi Penerbit ----------

    function terbitkan(address _pemilik, string calldata _namaPenerima, string calldata _judul)
        external
        hanyaPenerbit
        returns (uint256)
    {
        require(_pemilik != address(0), "Alamat pemilik tidak valid");
        require(bytes(_namaPenerima).length > 0, "Nama penerima kosong");
        require(bytes(_judul).length > 0, "Judul kosong");

        uint256 id = daftarSertifikat.length;
        daftarSertifikat.push(Sertifikat(id, msg.sender, _pemilik, _namaPenerima, _judul, false));

        emit SertifikatDiterbitkan(id, msg.sender, _pemilik, _judul);
        return id;
    }

    /// @notice Hanya penerbit asli (yang masih berstatus penerbit) yang bisa mengedit,
    ///         dan hanya selama sertifikat belum dicabut.
    function edit(uint256 _id, string calldata _namaPenerima, string calldata _judul)
        external
        sertifikatAda(_id)
    {
        Sertifikat storage s = daftarSertifikat[_id];
        require(msg.sender == s.penerbit && adalahPenerbit[msg.sender], "Hanya penerbit asli");
        require(!s.dicabut, "Sertifikat sudah dicabut");
        require(bytes(_namaPenerima).length > 0, "Nama penerima kosong");
        require(bytes(_judul).length > 0, "Judul kosong");

        s.namaPenerima = _namaPenerima;
        s.judul = _judul;

        emit SertifikatDiedit(_id, _namaPenerima, _judul);
    }

    /// @notice Mencabut (menghapus) sertifikat. Data tetap tercatat di blockchain,
    ///         tetapi status berubah menjadi Dicabut sehingga tidak lagi valid.
    function cabut(uint256 _id) external sertifikatAda(_id) {
        Sertifikat storage s = daftarSertifikat[_id];
        bool penerbitAsli = msg.sender == s.penerbit && adalahPenerbit[msg.sender];
        require(penerbitAsli || msg.sender == admin, "Tidak berwenang mencabut");
        require(!s.dicabut, "Sudah dicabut");

        s.dicabut = true;
        emit SertifikatDicabut(_id, msg.sender);
    }

    // ---------- Fungsi Baca (publik) ----------

    function jumlahSertifikat() external view returns (uint256) {
        return daftarSertifikat.length;
    }

    function getSertifikat(uint256 _id)
        external
        view
        sertifikatAda(_id)
        returns (
            uint256 id,
            address penerbit,
            address pemilik,
            string memory namaPenerima,
            string memory judul,
            bool dicabut
        )
    {
        Sertifikat storage s = daftarSertifikat[_id];
        return (s.id, s.penerbit, s.pemilik, s.namaPenerima, s.judul, s.dicabut);
    }

    /// @notice Verifikasi cepat: true jika sertifikat ada dan belum dicabut.
    function verifikasi(uint256 _id) external view returns (bool) {
        if (_id >= daftarSertifikat.length) return false;
        return !daftarSertifikat[_id].dicabut;
    }
}
