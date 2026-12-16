import React, { useState } from 'react';
import {
  HeartHandshake,
  Star,
  Smile,
  Meh,
  Frown,
  Sparkles,
  Send,
  PlusCircle,
  FileSpreadsheet,
  CheckCircle2,
  Printer,
  FileDown,
  Search,
  Filter,
  BarChart3,
  Calendar,
  User,
  MapPin,
  Briefcase,
  TrendingUp,
  Award,
  Layers,
  Info,
  ShieldCheck,
  Pencil,
  Trash2,
  Edit3,
  AlertTriangle,
  X,
  Check,
  SlidersHorizontal
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { IkmSurveyEntry, IkmRatingValue, IkmRatingLevel, AppUser } from '../types';

interface IndeksKepuasanMasyarakatProps {
  ikmList: IkmSurveyEntry[];
  onSaveSurvey: (entry: IkmSurveyEntry) => void;
  onUpdateSurvey?: (entry: IkmSurveyEntry) => void;
  onDeleteSurvey?: (id: string) => void;
  currentUser: AppUser | null;
}

// 5 Pernyataan Evaluasi Kepuasan Masyarakat (Masing-masing bernilai maksimal 20, total 100)
export const PERNYATAAN_IKM_CONFIG = [
  {
    id: 1,
    key: 'pernyataan1' as const,
    title: 'Pernyataan 1: Materi PBJT Makanan dan Minuman.',
    deskripsi: 'Bagaimana Penjelasan mengenai ketentuan dan tata cara pemungutan PBJT atas konsumsi/katering kegiatan sekolah mudah dipahami?',
  },
  {
    id: 2,
    key: 'pernyataan2' as const,
    title: 'Pernyataan 2: Materi PBB-P2 Sekolah',
    deskripsi: 'Bagiamana Penjelasan mengenai objek, pengecualian, dan kewajiban PBB-P2 di lingkungan sekolah sudah jelas?',
  },
  {
    id: 3,
    key: 'pernyataan3' as const,
    title: 'Pernyataan 3: Penyampaian Narasumber.',
    deskripsi: 'Bagiamana Narasumber menyampaikan materi secara komunikatif dan mampu menjawab pertanyaan peserta dengan tepat. ?',
  },
  {
    id: 4,
    key: 'pernyataan4' as const,
    title: 'Pernyataan 4: Interaksi dan Sesi Tanya Jawab',
    deskripsi: 'Bagiaman Waktu diskusi dan tanya jawab memadai untuk membahas pertanyaan dari kepala sekolah, bendahara, dan guru?',
  },
  {
    id: 5,
    key: 'pernyataan5' as const,
    title: 'Pernyataan 5: Sosialisasi',
    deskripsi: 'Bagaimana kegiatan kelancaran jalannya sosialisasi dan apakah kegiatan sosilaisasi perlu dilanjutkan ?',
  },
];

// Opsi Penilaian dengan Nilai dan Emote
export const OPSI_NILAI: {
  level: IkmRatingLevel;
  nilai: IkmRatingValue;
  emoji: string;
  label: string;
  colorClass: string;
  bgSelectedClass: string;
  borderClass: string;
  icon: string;
}[] = [
  {
    level: 'Sangat Baik',
    nilai: 20,
    emoji: '🤩',
    label: 'Sangat Baik (Nilai 20)',
    colorClass: 'text-emerald-400',
    bgSelectedClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500',
    borderClass: 'hover:border-emerald-500/60',
    icon: 'star',
  },
  {
    level: 'Baik',
    nilai: 15,
    emoji: '😊',
    label: 'Baik (Nilai 15)',
    colorClass: 'text-blue-400',
    bgSelectedClass: 'bg-blue-500/20 text-blue-300 border-blue-500',
    borderClass: 'hover:border-blue-500/60',
    icon: 'smile',
  },
  {
    level: 'Cukup',
    nilai: 10,
    emoji: '😐',
    label: 'Cukup (Nilai 10)',
    colorClass: 'text-amber-400',
    bgSelectedClass: 'bg-amber-500/20 text-amber-300 border-amber-500',
    borderClass: 'hover:border-amber-500/60',
    icon: 'meh',
  },
  {
    level: 'Kurang',
    nilai: 5,
    emoji: '🙁',
    label: 'Kurang (Nilai 5)',
    colorClass: 'text-rose-400',
    bgSelectedClass: 'bg-rose-500/20 text-rose-300 border-rose-500',
    borderClass: 'hover:border-rose-500/60',
    icon: 'frown',
  },
];

export const IndeksKepuasanMasyarakat: React.FC<IndeksKepuasanMasyarakatProps> = ({
  ikmList,
  onSaveSurvey,
  onUpdateSurvey,
  onDeleteSurvey,
  currentUser,
}) => {
  const isInternalUser = currentUser !== null && (currentUser.role === 'admin' || currentUser.role === 'user');
  const isAdmin = isInternalUser;
  const [activeSubTab, setActiveSubTab] = useState<'form' | 'rekap'>('form');

  // Form State
  const [nama, setNama] = useState('');
  const [alamat, setAlamat] = useState('');
  const [kegiatan, setKegiatan] = useState('');
  const [nomorKontak, setNomorKontak] = useState('');
  const [saranMasukan, setSaranMasukan] = useState('');

  // 5 Pernyataan State (Default 20 = Sangat Baik)
  const [ratings, setRatings] = useState<{
    pernyataan1: IkmRatingValue;
    pernyataan2: IkmRatingValue;
    pernyataan3: IkmRatingValue;
    pernyataan4: IkmRatingValue;
    pernyataan5: IkmRatingValue;
  }>({
    pernyataan1: 20,
    pernyataan2: 20,
    pernyataan3: 20,
    pernyataan4: 20,
    pernyataan5: 20,
  });

  const [formSubmittedSuccess, setFormSubmittedSuccess] = useState(false);

  // Rekap Filters & Print/PDF Paper Config
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPredikat, setFilterPredikat] = useState<string>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [paperSize, setPaperSize] = useState<'a4' | 'f4' | 'letter' | 'legal'>('a4');
  const [paperOrientation, setPaperOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [paperMarginMm, setPaperMarginMm] = useState<number>(12);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Perhitungan Nilai Total Form Saat Ini
  const currentTotalNilai =
    ratings.pernyataan1 +
    ratings.pernyataan2 +
    ratings.pernyataan3 +
    ratings.pernyataan4 +
    ratings.pernyataan5;

  const getPredikat = (total: number): 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang' => {
    if (total >= 88) return 'Sangat Baik';
    if (total >= 70) return 'Baik';
    if (total >= 50) return 'Cukup';
    return 'Kurang';
  };

  const currentPredikat = getPredikat(currentTotalNilai);

  // State Modal Edit Responden IKM
  const [editingItem, setEditingItem] = useState<IkmSurveyEntry | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editAlamat, setEditAlamat] = useState('');
  const [editKegiatan, setEditKegiatan] = useState('');
  const [editNomorKontak, setEditNomorKontak] = useState('');
  const [editSaranMasukan, setEditSaranMasukan] = useState('');
  const [editRatings, setEditRatings] = useState<{
    pernyataan1: IkmRatingValue;
    pernyataan2: IkmRatingValue;
    pernyataan3: IkmRatingValue;
    pernyataan4: IkmRatingValue;
    pernyataan5: IkmRatingValue;
  }>({
    pernyataan1: 20,
    pernyataan2: 20,
    pernyataan3: 20,
    pernyataan4: 20,
    pernyataan5: 20,
  });

  const editTotalNilai =
    editRatings.pernyataan1 +
    editRatings.pernyataan2 +
    editRatings.pernyataan3 +
    editRatings.pernyataan4 +
    editRatings.pernyataan5;

  const editPredikat = getPredikat(editTotalNilai);

  // State Modal Konfirmasi Hapus Responden IKM
  const [deletingItem, setDeletingItem] = useState<IkmSurveyEntry | null>(null);

  const handleStartEdit = (item: IkmSurveyEntry) => {
    setEditingItem(item);
    setEditNama(item.nama);
    setEditAlamat(item.alamat);
    setEditKegiatan(item.kegiatan);
    setEditNomorKontak(item.nomorKontak || '');
    setEditSaranMasukan(item.saranMasukan || '');
    setEditRatings({
      pernyataan1: item.pernyataan1,
      pernyataan2: item.pernyataan2,
      pernyataan3: item.pernyataan3,
      pernyataan4: item.pernyataan4,
      pernyataan5: item.pernyataan5,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    if (!editNama.trim()) {
      alert('Mohon isi nama lengkap responden.');
      return;
    }
    if (!editAlamat.trim()) {
      alert('Mohon isi alamat responden.');
      return;
    }
    if (!editKegiatan.trim()) {
      alert('Mohon isi nama kegiatan / jenis layanan.');
      return;
    }

    const updatedEntry: IkmSurveyEntry = {
      ...editingItem,
      nama: editNama.trim(),
      alamat: editAlamat.trim(),
      kegiatan: editKegiatan.trim(),
      nomorKontak: editNomorKontak.trim() || undefined,
      pernyataan1: editRatings.pernyataan1,
      pernyataan2: editRatings.pernyataan2,
      pernyataan3: editRatings.pernyataan3,
      pernyataan4: editRatings.pernyataan4,
      pernyataan5: editRatings.pernyataan5,
      saranMasukan: editSaranMasukan.trim() || undefined,
      totalNilai: editTotalNilai,
      predikat: editPredikat,
      updatedAt: new Date().toISOString(),
    };

    if (onUpdateSurvey) {
      onUpdateSurvey(updatedEntry);
    }
    setEditingItem(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingItem) return;
    if (onDeleteSurvey) {
      onDeleteSurvey(deletingItem.id);
    }
    setDeletingItem(null);
  };

  // Submit Handler
  const handleSubmitSurvey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      alert('Mohon isi nama lengkap responden.');
      return;
    }
    if (!alamat.trim()) {
      alert('Mohon isi alamat responden.');
      return;
    }
    if (!kegiatan.trim()) {
      alert('Mohon isi nama kegiatan / jenis layanan.');
      return;
    }

    const nextNumber = String(ikmList.length + 1).padStart(3, '0');
    const newEntry: IkmSurveyEntry = {
      id: `ikm-${Date.now()}`,
      nomorResponden: `IKM/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${nextNumber}`,
      nama: nama.trim(),
      alamat: alamat.trim(),
      kegiatan: kegiatan.trim(),
      nomorKontak: nomorKontak.trim() || undefined,
      tanggalSurvey: new Date().toISOString().split('T')[0],
      pernyataan1: ratings.pernyataan1,
      pernyataan2: ratings.pernyataan2,
      pernyataan3: ratings.pernyataan3,
      pernyataan4: ratings.pernyataan4,
      pernyataan5: ratings.pernyataan5,
      saranMasukan: saranMasukan.trim() || undefined,
      totalNilai: currentTotalNilai,
      predikat: currentPredikat,
      petugasPencatat: currentUser?.name || 'Masyarakat / Wajib Pajak Mandiri',
      createdAt: new Date().toISOString(),
    };

    onSaveSurvey(newEntry);
    setFormSubmittedSuccess(true);

    // Reset Form
    setNama('');
    setAlamat('');
    setKegiatan('');
    setNomorKontak('');
    setSaranMasukan('');
    setRatings({
      pernyataan1: 20,
      pernyataan2: 20,
      pernyataan3: 20,
      pernyataan4: 20,
      pernyataan5: 20,
    });

    setTimeout(() => {
      setFormSubmittedSuccess(false);
      if (isAdmin) {
        setActiveSubTab('rekap');
      }
    }, 1500);
  };

  // ==========================================
  // KALKULASI STATISTIK REKAP LAPORAN
  // ==========================================
  const totalResponden = ikmList.length;
  const grandTotalNilai = ikmList.reduce((acc, curr) => acc + curr.totalNilai, 0);
  const rataRataNilai = totalResponden > 0 ? (grandTotalNilai / totalResponden) : 0;
  const predikatKeseluruhan = getPredikat(rataRataNilai);

  // Rata-rata per pernyataan
  const avgP1 = totalResponden > 0 ? ikmList.reduce((acc, c) => acc + c.pernyataan1, 0) / totalResponden : 0;
  const avgP2 = totalResponden > 0 ? ikmList.reduce((acc, c) => acc + c.pernyataan2, 0) / totalResponden : 0;
  const avgP3 = totalResponden > 0 ? ikmList.reduce((acc, c) => acc + c.pernyataan3, 0) / totalResponden : 0;
  const avgP4 = totalResponden > 0 ? ikmList.reduce((acc, c) => acc + c.pernyataan4, 0) / totalResponden : 0;
  const avgP5 = totalResponden > 0 ? ikmList.reduce((acc, c) => acc + c.pernyataan5, 0) / totalResponden : 0;

  // Filtered List untuk tabel rekap
  const filteredList = ikmList.filter((item) => {
    const matchPredikat = filterPredikat === 'all' || item.predikat === filterPredikat;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      item.nama.toLowerCase().includes(q) ||
      item.alamat.toLowerCase().includes(q) ||
      item.kegiatan.toLowerCase().includes(q) ||
      item.nomorResponden.toLowerCase().includes(q);
    return matchPredikat && matchSearch;
  });

  // Konfigurasi Ukuran Kertas Resmi (mm)
  const PAPER_DIMENSIONS_MM: Record<'a4' | 'f4' | 'letter' | 'legal', { label: string; width: number; height: number; cssName: string }> = {
    a4: { label: 'A4 (210 × 297 mm)', width: 210, height: 297, cssName: 'A4' },
    f4: { label: 'F4 / Folio (215 × 330 mm)', width: 215, height: 330, cssName: '215mm 330mm' },
    letter: { label: 'Letter (216 × 279 mm)', width: 215.9, height: 279.4, cssName: 'letter' },
    legal: { label: 'Legal (216 × 356 mm)', width: 215.9, height: 355.6, cssName: 'legal' },
  };

  const activePaperSpec = PAPER_DIMENSIONS_MM[paperSize];
  const activePaperWidthMm = paperOrientation === 'portrait' ? activePaperSpec.width : activePaperSpec.height;
  const activePaperHeightMm = paperOrientation === 'portrait' ? activePaperSpec.height : activePaperSpec.width;

  const filteredAvgTotal = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.totalNilai, 0) / filteredList.length
    : 0;
  const filteredAvgP1 = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.pernyataan1, 0) / filteredList.length
    : 0;
  const filteredAvgP2 = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.pernyataan2, 0) / filteredList.length
    : 0;
  const filteredAvgP3 = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.pernyataan3, 0) / filteredList.length
    : 0;
  const filteredAvgP4 = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.pernyataan4, 0) / filteredList.length
    : 0;
  const filteredAvgP5 = filteredList.length > 0
    ? filteredList.reduce((a, c) => a + c.pernyataan5, 0) / filteredList.length
    : 0;
  const filteredPredikat = getPredikat(filteredAvgTotal);

  // Unduh File PDF Resmi Sesuai Ukuran Kertas & Orientasi
  const handleDownloadPdf = () => {
    setIsGeneratingPdf(true);
    try {
      const formatParam: string | [number, number] =
        paperSize === 'f4'
          ? [215, 330]
          : paperSize;

      const doc = new jsPDF({
        orientation: paperOrientation,
        unit: 'mm',
        format: formatParam,
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = paperMarginMm;
      const contentWidth = pageWidth - margin * 2;
      const centerX = pageWidth / 2;

      // Kop Surat Resmi
      doc.setFont('times', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text('PEMERINTAH KABUPATEN HULU SUNGAI UTARA', centerX, margin + 4, { align: 'center' });

      doc.setFontSize(14);
      doc.text('BADAN PENDAPATAN DAERAH (BAPENDA)', centerX, margin + 10, { align: 'center' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        'Jl. Basuki Rahmat No. 01, Amuntai • Telp. (0527) 61234 • Email: bapenda@hulusungaiutarakab.go.id • Kodepos 71415',
        centerX,
        margin + 15,
        { align: 'center' }
      );

      // Garis Ganda Kop Surat
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.7);
      doc.line(margin, margin + 17.5, pageWidth - margin, margin + 17.5);
      doc.setLineWidth(0.25);
      doc.line(margin, margin + 18.6, pageWidth - margin, margin + 18.6);

      // Judul Dokumen
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      const titleText = 'REKAPITULASI LAPORAN INDEKS KEPUASAN MASYARAKAT (IKM)';
      doc.text(titleText, centerX, margin + 25.5, { align: 'center' });
      const titleWidth = doc.getTextWidth(titleText);
      doc.setLineWidth(0.35);
      doc.line(centerX - titleWidth / 2, margin + 26.5, centerX + titleWidth / 2, margin + 26.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const formattedDate = new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
      doc.text(
        `Periode Tahun Anggaran ${new Date().getFullYear()} • Total Responden: ${filteredList.length} Orang • Dicetak: ${formattedDate}`,
        centerX,
        margin + 31.5,
        { align: 'center' }
      );

      // Box Ringkasan Skor
      const summaryY = margin + 35;
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, summaryY, contentWidth, 14, 2, 2, 'FD');

      const colW = contentWidth / 3;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Total Responden:', margin + colW * 0.5, summaryY + 5, { align: 'center' });
      doc.text('Rata-Rata Nilai IKM:', margin + colW * 1.5, summaryY + 5, { align: 'center' });
      doc.text('Mutu Pelayanan:', margin + colW * 2.5, summaryY + 5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`${filteredList.length} Wajib Pajak`, margin + colW * 0.5, summaryY + 10.5, { align: 'center' });
      doc.setTextColor(6, 95, 70);
      doc.text(`${filteredAvgTotal.toFixed(1)} / 100`, margin + colW * 1.5, summaryY + 10.5, { align: 'center' });
      doc.setTextColor(30, 58, 138);
      doc.text(filteredPredikat, margin + colW * 2.5, summaryY + 10.5, { align: 'center' });

      // Tabel Rekapitulasi Responden
      const isCompact = paperOrientation === 'portrait' && (paperSize === 'a4' || paperSize === 'letter');
      const tableBody = filteredList.map((item, idx) => [
        String(idx + 1),
        item.nama,
        item.alamat,
        item.kegiatan,
        String(item.pernyataan1),
        String(item.pernyataan2),
        String(item.pernyataan3),
        String(item.pernyataan4),
        String(item.pernyataan5),
        String(item.totalNilai),
        item.predikat,
      ]);

      autoTable(doc, {
        startY: summaryY + 18,
        margin: { left: margin, right: margin, bottom: margin },
        theme: 'grid',
        head: [['No', 'Nama Responden', 'Alamat', 'Kegiatan / Layanan', 'P1', 'P2', 'P3', 'P4', 'P5', 'Total', 'Predikat']],
        body: tableBody,
        foot: [[
          { content: 'RATA-RATA NILAI:', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
          filteredAvgP1.toFixed(1),
          filteredAvgP2.toFixed(1),
          filteredAvgP3.toFixed(1),
          filteredAvgP4.toFixed(1),
          filteredAvgP5.toFixed(1),
          filteredAvgTotal.toFixed(1),
          filteredPredikat,
        ]],
        showHead: 'everyPage',
        showFoot: 'lastPage',
        styles: {
          font: 'helvetica',
          fontSize: isCompact ? 7.2 : 8.2,
          cellPadding: isCompact ? 1.6 : 2.2,
          textColor: [15, 23, 42],
          lineColor: [100, 116, 139],
          lineWidth: 0.2,
          overflow: 'linebreak',
          valign: 'middle',
        },
        headStyles: {
          fillColor: [226, 232, 240],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          halign: 'center',
        },
        footStyles: {
          fillColor: [226, 232, 240],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          halign: 'center',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: contentWidth * 0.045 },
          1: { fontStyle: 'bold', cellWidth: contentWidth * 0.17 },
          2: { cellWidth: contentWidth * 0.18 },
          3: { cellWidth: contentWidth * 0.195 },
          4: { halign: 'center', cellWidth: contentWidth * 0.05 },
          5: { halign: 'center', cellWidth: contentWidth * 0.05 },
          6: { halign: 'center', cellWidth: contentWidth * 0.05 },
          7: { halign: 'center', cellWidth: contentWidth * 0.05 },
          8: { halign: 'center', cellWidth: contentWidth * 0.05 },
          9: { halign: 'center', fontStyle: 'bold', cellWidth: contentWidth * 0.065 },
          10: { halign: 'center', cellWidth: contentWidth * 0.095 },
        },
      });

      // Blok Tanda Tangan Pejabat Pengesah
      const lastTableY = ((doc as any).lastAutoTable?.finalY as number | undefined) || summaryY + 35;
      let signY = lastTableY + 10;
      const neededSignatureHeight = 36;
      if (signY + neededSignatureHeight > pageHeight - margin) {
        doc.addPage();
        signY = margin + 8;
      }

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.line(margin, signY - 4, pageWidth - margin, signY - 4);

      const leftSignX = margin + contentWidth * 0.22;
      const rightSignX = margin + contentWidth * 0.78;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Mengetahui,', leftSignX, signY, { align: 'center' });
      doc.text(`Amuntai, ${formattedDate}`, rightSignX, signY, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.text('Kepala Bapenda Kab. HSU', leftSignX, signY + 4.5, { align: 'center' });
      doc.text('Kabid Pendataan & Penilaian', rightSignX, signY + 4.5, { align: 'center' });

      const namaKaban = 'H. SUPIAN, S.Sos, M.AP';
      const namaKabid = currentUser?.name || 'Rija, S.STP, M.IP';
      const nipKabid = currentUser?.nip || '19880512 201001 1 003';

      doc.text(namaKaban, leftSignX, signY + 23, { align: 'center' });
      const wKaban = doc.getTextWidth(namaKaban);
      doc.line(leftSignX - wKaban / 2, signY + 23.8, leftSignX + wKaban / 2, signY + 23.8);

      doc.text(namaKabid, rightSignX, signY + 23, { align: 'center' });
      const wKabid = doc.getTextWidth(namaKabid);
      doc.line(rightSignX - wKabid / 2, signY + 23.8, rightSignX + wKabid / 2, signY + 23.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('NIP. 19740612 199803 1 004', leftSignX, signY + 27.5, { align: 'center' });
      doc.text(`NIP. ${nipKabid}`, rightSignX, signY + 27.5, { align: 'center' });

      const fileStamp = new Date().toISOString().split('T')[0];
      doc.save(`Rekap_IKM_Bapenda_HSU_${paperSize.toUpperCase()}_${paperOrientation}_${fileStamp}.pdf`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Cetak via Isolated Iframe agar Ukuran Kertas & Margin Persis Saat Print / Save PDF
  const handlePrint = () => {
    const pageCssSize =
      paperSize === 'f4'
        ? (paperOrientation === 'portrait' ? '215mm 330mm' : '330mm 215mm')
        : `${activePaperSpec.cssName} ${paperOrientation}`;

    const formattedDate = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const escapeHtml = (val: string) =>
      String(val || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml = filteredList
      .map(
        (item, idx) => `
          <tr>
            <td class="text-center mono">${idx + 1}</td>
            <td class="bold">${escapeHtml(item.nama)}</td>
            <td>${escapeHtml(item.alamat)}</td>
            <td>${escapeHtml(item.kegiatan)}</td>
            <td class="text-center mono">${item.pernyataan1}</td>
            <td class="text-center mono">${item.pernyataan2}</td>
            <td class="text-center mono">${item.pernyataan3}</td>
            <td class="text-center mono">${item.pernyataan4}</td>
            <td class="text-center mono">${item.pernyataan5}</td>
            <td class="text-center mono bold">${item.totalNilai}</td>
            <td class="text-center">${escapeHtml(item.predikat)}</td>
          </tr>
        `
      )
      .join('');

    const tableFontPt = paperOrientation === 'portrait' && (paperSize === 'a4' || paperSize === 'letter') ? '8pt' : '9pt';

    const printHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap IKM Bapenda HSU</title>
  <style>
    @page {
      size: ${pageCssSize};
      margin: ${paperMarginMm}mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 9.5pt;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .kop {
      text-align: center;
      border-bottom: 3px double #0f172a;
      padding-bottom: 8px;
      margin-bottom: 14px;
      font-family: 'Times New Roman', Times, serif;
    }
    .kop h2 { margin: 0; font-size: 12pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; }
    .kop h1 { margin: 2px 0; font-size: 14pt; font-weight: 900; text-transform: uppercase; }
    .kop p { margin: 2px 0 0; font-size: 8pt; font-family: Arial, sans-serif; font-style: italic; color: #334155; }
    .judul { text-align: center; margin: 12px 0; }
    .judul h3 { margin: 0; font-size: 11pt; font-weight: 700; text-decoration: underline; text-transform: uppercase; }
    .judul p { margin: 3px 0 0; font-size: 8.5pt; color: #475569; }
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      text-align: center;
      background: #f1f5f9;
      border: 1px solid #94a3b8;
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 14px;
    }
    .summary span { display: block; font-size: 7.5pt; color: #475569; }
    .summary strong { font-size: 10pt; color: #0f172a; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${tableFontPt};
      table-layout: fixed;
      word-wrap: break-word;
    }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td {
      border: 1px solid #475569;
      padding: 4px 5px;
      vertical-align: middle;
    }
    th {
      background: #e2e8f0;
      font-weight: 700;
      text-align: center;
    }
    tfoot td {
      background: #e2e8f0;
      font-weight: 700;
      border-top: 2px solid #334155;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: 700; }
    .mono { font-family: 'Courier New', Courier, monospace; }
    .ttd-wrap {
      display: flex;
      justify-content: space-between;
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1px solid #cbd5e1;
      page-break-inside: avoid;
      break-inside: avoid;
      font-size: 9pt;
    }
    .ttd-box { width: 42%; text-align: center; }
    .ttd-box p { margin: 0 0 2px; }
    .ttd-space { height: 52px; }
    .ttd-nip { font-size: 7.5pt; color: #475569; }
  </style>
</head>
<body>
  <div class="kop">
    <h2>Pemerintah Kabupaten Hulu Sungai Utara</h2>
    <h1>Badan Pendapatan Daerah (Bapenda)</h1>
    <p>Jl. Basuki Rahmat No. 01, Amuntai &bull; Telp. (0527) 61234 &bull; Email: bapenda@hulusungaiutarakab.go.id &bull; Kodepos 71415</p>
  </div>
  <div class="judul">
    <h3>Rekapitulasi Laporan Indeks Kepuasan Masyarakat (IKM)</h3>
    <p>Periode Tahun Anggaran ${new Date().getFullYear()} &bull; Total Responden: ${filteredList.length} Orang</p>
  </div>
  <div class="summary">
    <div><span>Total Responden:</span><strong>${filteredList.length} Wajib Pajak</strong></div>
    <div><span>Rata-Rata Nilai IKM:</span><strong>${filteredAvgTotal.toFixed(1)} / 100</strong></div>
    <div><span>Mutu Pelayanan:</span><strong>${escapeHtml(filteredPredikat)}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:4.5%">No</th>
        <th style="width:17%; text-align:left">Nama Responden</th>
        <th style="width:18%; text-align:left">Alamat</th>
        <th style="width:19.5%; text-align:left">Kegiatan / Layanan</th>
        <th style="width:5%">P1</th>
        <th style="width:5%">P2</th>
        <th style="width:5%">P3</th>
        <th style="width:5%">P4</th>
        <th style="width:5%">P5</th>
        <th style="width:6.5%">Total</th>
        <th style="width:9.5%">Predikat</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="4" class="text-right">RATA-RATA NILAI:</td>
        <td class="text-center mono">${filteredAvgP1.toFixed(1)}</td>
        <td class="text-center mono">${filteredAvgP2.toFixed(1)}</td>
        <td class="text-center mono">${filteredAvgP3.toFixed(1)}</td>
        <td class="text-center mono">${filteredAvgP4.toFixed(1)}</td>
        <td class="text-center mono">${filteredAvgP5.toFixed(1)}</td>
        <td class="text-center mono">${filteredAvgTotal.toFixed(1)}</td>
        <td class="text-center">${escapeHtml(filteredPredikat)}</td>
      </tr>
    </tfoot>
  </table>
  <div class="ttd-wrap">
    <div class="ttd-box">
      <p>Mengetahui,</p>
      <p class="bold">Kepala Bapenda Kab. HSU</p>
      <div class="ttd-space"></div>
      <p class="bold" style="text-decoration:underline">H. SUPIAN, S.Sos, M.AP</p>
      <p class="ttd-nip">NIP. 19740612 199803 1 004</p>
    </div>
    <div class="ttd-box">
      <p>Amuntai, ${formattedDate}</p>
      <p class="bold">Kabid Pendataan &amp; Penilaian</p>
      <div class="ttd-space"></div>
      <p class="bold" style="text-decoration:underline">${escapeHtml(currentUser?.name || 'Rija, S.STP, M.IP')}</p>
      <p class="ttd-nip">NIP. ${escapeHtml(currentUser?.nip || '19880512 201001 1 003')}</p>
    </div>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    frameDoc.open();
    frameDoc.write(printHtml);
    frameDoc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1500);
      }
    }, 200);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-in fade-in duration-300">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-teal-950/80 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden mb-8">
        <div className="absolute -right-10 -bottom-10 w-60 h-60 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <HeartHandshake className="w-48 h-48 text-emerald-400" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5 mb-2.5">
              <span className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Indeks Kepuasan Masyarakat (IKM)</span>
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                Bapenda Hulu Sungai Utara
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Survei &amp; Rekapitulasi Indeks Kepuasan Masyarakat
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
              Instrumen evaluasi mutu pelayanan perpajakan dan retribusi daerah Pemkab HSU dengan 
              <strong className="text-emerald-300"> 5 Pernyataan Standar Pelayanan (masing-masing bernilai 20 poin)</strong> 
              dilengkapi emotikon ekspresi tingkat kepuasan.
            </p>
          </div>

          {/* Quick Tab Switcher */}
          <div className="flex items-center bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800 shrink-0">
            <button
              onClick={() => setActiveSubTab('form')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                activeSubTab === 'form'
                  ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Form Survei IKM</span>
            </button>

            {isAdmin && (
              <button
                onClick={() => setActiveSubTab('rekap')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                  activeSubTab === 'rekap'
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Rekap Laporan IKM</span>
                <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-500/20 text-amber-300 font-extrabold uppercase border border-amber-500/30">
                  Admin
                </span>
                {totalResponden > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-900 text-emerald-300 border border-emerald-500/30 font-extrabold">
                    {totalResponden}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODE 1: FORM SURVEI INDEKS KEPUASAN MASYARAKAT */}
      {/* ======================================================== */}
      {activeSubTab === 'form' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Kolom Kiri: Form Input Data & 5 Pernyataan */}
          <div className="lg:col-span-2 space-y-6">
            <form onSubmit={handleSubmitSurvey} className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
              
              <div className="border-b border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <User className="w-5 h-5 text-emerald-400" />
                  <span>Identitas Responden &amp; Kegiatan Pelayanan</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Isikan data Wajib Pajak / masyarakat yang menerima pelayanan dari Bapenda HSU.
                </p>
              </div>

              {/* Form Input: Nama, Alamat, Kegiatan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Nama Lengkap Responden <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Contoh: H. Fahrurrazi / PT Borneo Maju / Ny. Salbiah"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Alamat Lengkap Responden <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={alamat}
                      onChange={(e) => setAlamat(e.target.value)}
                      placeholder="Contoh: Jl. Basuki Rahmat No. 15, Kel. Murung Sari, Amuntai Tengah"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Nama Kegiatan / Jenis Layanan <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={kegiatan}
                      onChange={(e) => setKegiatan(e.target.value)}
                      placeholder="Contoh: Konsultasi PBB-P2 / Pendaftaran Pajak Reklame / Retribusi Pasar"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Nomor WhatsApp / Kontak (Opsional)
                  </label>
                  <input
                    type="text"
                    value={nomorKontak}
                    onChange={(e) => setNomorKontak(e.target.value)}
                    placeholder="08xx-xxxx-xxxx"
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* 5 PERNYATAAN EVALUASI KEPUASAN (Masing-masing 20 Nilai) */}
              <div className="border-t border-slate-800 pt-6 space-y-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                      <Star className="w-5 h-5 text-amber-400" />
                      <span>5 Pernyataan Evaluasi Pelayanan (Nilai Maksimal 20 / Item)</span>
                    </h3>
                    <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                      Total Maksimal: 100 Poin
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Pilih salah satu ekspresi emote untuk setiap butir pernyataan: Sangat Baik (20), Baik (15), Cukup (10), atau Kurang (5).
                  </p>
                </div>

                {PERNYATAAN_IKM_CONFIG.map((pernyataan, idx) => {
                  const currentValue = ratings[pernyataan.key];

                  return (
                    <div
                      key={pernyataan.id}
                      className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800/90 hover:border-slate-700 transition-all space-y-3.5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span className="text-[11px] font-extrabold text-emerald-400 uppercase tracking-wider block">
                            Pernyataan {idx + 1}
                          </span>
                          <h4 className="text-sm font-bold text-white mt-0.5">
                            {pernyataan.title}
                          </h4>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {pernyataan.deskripsi}
                          </p>
                        </div>

                        {/* Current Badge */}
                        <div className="text-right shrink-0">
                          <span className="inline-block px-3 py-1 rounded-xl text-xs font-black bg-slate-900 border border-emerald-500/40 text-emerald-300 shadow-sm">
                            Nilai: {currentValue} / 20
                          </span>
                        </div>
                      </div>

                      {/* 4 Emote Options: Sangat Baik (20), Baik (15), Cukup (10), Kurang (5) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                        {OPSI_NILAI.map((opsi) => {
                          const isSelected = currentValue === opsi.nilai;

                          return (
                            <button
                              key={opsi.nilai}
                              type="button"
                              onClick={() => {
                                setRatings((prev) => ({
                                  ...prev,
                                  [pernyataan.key]: opsi.nilai,
                                }));
                              }}
                              className={`p-3 rounded-2xl border text-center transition-all duration-200 cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                                isSelected
                                  ? `${opsi.bgSelectedClass} ring-2 ring-emerald-500/40 shadow-lg scale-[1.02]`
                                  : `bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white ${opsi.borderClass} hover:bg-slate-800/60`
                              }`}
                            >
                              <span className="text-2xl select-none animate-bounce-subtle">{opsi.emoji}</span>
                              <span className="text-xs font-extrabold">{opsi.level}</span>
                              <span className="text-[10px] font-bold opacity-80">
                                Nilai: {opsi.nilai}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Saran dan Masukan */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Saran &amp; Masukan Perbaikan Pelayanan (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={saranMasukan}
                    onChange={(e) => setSaranMasukan(e.target.value)}
                    placeholder="Tuliskan apresiasi, saran, atau kritik membangun untuk peningkatan mutu layanan Bapenda Kabupaten Hulu Sungai Utara..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  Petugas Pencatat:{' '}
                  <strong className="text-white">
                    {currentUser?.name || 'Masyarakat / Mandiri'}
                  </strong>
                </span>

                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs flex items-center gap-2 shadow-xl shadow-emerald-950/60 transition-all cursor-pointer active:scale-95"
                >
                  <Send className="w-4 h-4" />
                  <span>Simpan Hasil Survei IKM</span>
                </button>
              </div>

            </form>
          </div>

          {/* Kolom Kanan: Pratinjau Skor & Penjelasan */}
          <div className="space-y-6">
            
            {/* Live Score Card */}
            <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-500/40 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-xs font-extrabold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  <span>Skor IKM Form Ini</span>
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  5 Butir x 20
                </span>
              </div>

              <div className="my-6 text-center">
                <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 font-mono tracking-tight">
                  {currentTotalNilai}
                  <span className="text-2xl text-slate-500 font-sans"> / 100</span>
                </div>

                <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wide bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Predikat: {currentPredikat}</span>
                </div>
              </div>

              {/* Progress bar per pernyataan */}
              <div className="space-y-3 pt-3 border-t border-slate-800 text-xs">
                {PERNYATAAN_IKM_CONFIG.map((p) => {
                  const val = ratings[p.key];
                  const pct = (val / 20) * 100;
                  return (
                    <div key={p.id}>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span className="truncate max-w-[200px]">Pernyataan {p.id}</span>
                        <strong className="text-white font-mono">{val} ( {pct}% )</strong>
                      </div>
                      <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                        <div
                          className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pedoman Penilaian Permenpan */}
              <div className="mt-6 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-300">
                  <Info className="w-3.5 h-3.5 text-amber-400" />
                  <span>Tingkat Kepuasan &amp; Nilai Butir:</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="p-2 rounded-xl bg-emerald-950/30 border border-emerald-500/20 text-emerald-300">
                    <strong className="block text-white">🤩 Sangat Baik = 20</strong>
                    Mutu A (Sangat Memuaskan)
                  </div>
                  <div className="p-2 rounded-xl bg-blue-950/30 border border-blue-500/20 text-blue-300">
                    <strong className="block text-white">😊 Baik = 15</strong>
                    Mutu B (Memuaskan)
                  </div>
                  <div className="p-2 rounded-xl bg-amber-950/30 border border-amber-500/20 text-amber-300">
                    <strong className="block text-white">😐 Cukup = 10</strong>
                    Mutu C (Kurang Memuaskan)
                  </div>
                  <div className="p-2 rounded-xl bg-rose-950/30 border border-rose-500/20 text-rose-300">
                    <strong className="block text-white">🙁 Kurang = 5</strong>
                    Mutu D (Tidak Memuaskan)
                  </div>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ======================================================== */}
      {/* MODE 2: REKAP LAPORAN INDEKS KEPUASAN MASYARAKAT (KHUSUS ADMIN) */}
      {/* ======================================================== */}
      {activeSubTab === 'rekap' && (
        isAdmin ? (
          <div className="space-y-8">
          
          {/* Ringkasan Statistik IKM Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 shadow-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Total Responden Terdata
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-white font-mono">{totalResponden}</span>
                <span className="text-xs text-slate-400">Responden</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Wajib Pajak &amp; masyarakat penerima layanan
              </p>
            </div>

            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-5 shadow-xl">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                Rata-Rata Nilai IKM
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-emerald-400 font-mono">
                  {rataRataNilai.toFixed(1)}
                </span>
                <span className="text-xs text-slate-400">/ 100</span>
              </div>
              <p className="text-[11px] text-emerald-300 mt-2 font-bold">
                Predikat: {predikatKeseluruhan}
              </p>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 shadow-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Nilai Tertinggi Pelayanan
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-amber-400 font-mono">
                  {Math.max(...[avgP1, avgP2, avgP3, avgP4, avgP5]).toFixed(1)}
                </span>
                <span className="text-xs text-slate-400">/ 20</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-2 truncate">
                Rata-rata aspek tertinggi
              </p>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 shadow-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Tingkat Kepuasan Publik
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-teal-400 font-mono">
                  {((rataRataNilai / 100) * 100).toFixed(0)}%
                </span>
                <span className="text-xs text-teal-300">Sangat Positif</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                Berdasarkan 5 kriteria pelayanan
              </p>
            </div>

          </div>

          {/* Rincian Rata-Rata 5 Butir Pernyataan */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-400" />
                  <span>Rincian Rata-Rata Nilai 5 Pernyataan Evaluasi (Max 20 Poin)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Distribusi penilaian responden terhadap masing-masing unsur pelayanan Bapenda HSU.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Rekap IKM PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-2">
              {[
                { title: 'P1: Prosedur', desc: 'Kemudahan Alur', val: avgP1 },
                { title: 'P2: Kecepatan', desc: 'Respon Petugas', val: avgP2 },
                { title: 'P3: Keramahan', desc: 'Sikap & Kejelasan', val: avgP3 },
                { title: 'P4: Sarana', desc: 'Sistem SIPOTENSI', val: avgP4 },
                { title: 'P5: Hasil Layanan', desc: 'Penyelesaian Konsultasi', val: avgP5 },
              ].map((item, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80 text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                    {item.title}
                  </span>
                  <div className="text-2xl font-black text-emerald-400 font-mono my-1">
                    {item.val.toFixed(1)} <span className="text-xs text-slate-500 font-normal">/ 20</span>
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {item.desc}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Tabel Rekapitulasi Data Responden IKM */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
            
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-extrabold text-white">
                  Daftar Responden &amp; Hasil Rekapitulasi IKM ({filteredList.length})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Search */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, alamat, kegiatan..."
                    className="bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-48 sm:w-64"
                  />
                </div>

                {/* Filter Predikat */}
                <select
                  value={filterPredikat}
                  onChange={(e) => setFilterPredikat(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">Semua Predikat</option>
                  <option value="Sangat Baik">Sangat Baik (88-100)</option>
                  <option value="Baik">Baik (70-87)</option>
                  <option value="Cukup">Cukup (50-69)</option>
                  <option value="Kurang">Kurang (&lt;50)</option>
                </select>
              </div>
            </div>

            {/* Table */}
            {filteredList.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs">
                Tidak ada data responden survei IKM yang sesuai kriteria pencarian.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">No. Responden</th>
                      <th className="py-3 px-3">Nama &amp; Kontak</th>
                      <th className="py-3 px-3">Alamat</th>
                      <th className="py-3 px-3">Kegiatan / Layanan</th>
                      <th className="py-3 px-2 text-center" title="Pernyataan 1: Prosedur (Max 20)">P1</th>
                      <th className="py-3 px-2 text-center" title="Pernyataan 2: Respon (Max 20)">P2</th>
                      <th className="py-3 px-2 text-center" title="Pernyataan 3: Keramahan (Max 20)">P3</th>
                      <th className="py-3 px-2 text-center" title="Pernyataan 4: Sarana (Max 20)">P4</th>
                      <th className="py-3 px-2 text-center" title="Pernyataan 5: Hasil (Max 20)">P5</th>
                      <th className="py-3 px-3 text-right">Total Nilai</th>
                      <th className="py-3 px-3 text-center">Predikat</th>
                      <th className="py-3 px-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {filteredList.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3 font-mono font-semibold text-slate-300 whitespace-nowrap">
                          {item.nomorResponden}
                          <span className="block text-[10px] text-slate-500 font-sans">
                            {item.tanggalSurvey}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <strong className="text-white block">{item.nama}</strong>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {item.nomorKontak || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-[180px] truncate" title={item.alamat}>
                          {item.alamat}
                        </td>
                        <td className="py-3 px-3 max-w-[200px] truncate" title={item.kegiatan}>
                          <span className="text-emerald-300 font-medium">{item.kegiatan}</span>
                          {item.saranMasukan && (
                            <span className="block text-[10px] text-slate-400 italic truncate" title={item.saranMasukan}>
                              &quot;{item.saranMasukan}&quot;
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-slate-200">{item.pernyataan1}</td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-slate-200">{item.pernyataan2}</td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-slate-200">{item.pernyataan3}</td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-slate-200">{item.pernyataan4}</td>
                        <td className="py-3 px-2 text-center font-mono font-bold text-slate-200">{item.pernyataan5}</td>
                        <td className="py-3 px-3 text-right font-mono font-black text-emerald-400 text-sm whitespace-nowrap">
                          {item.totalNilai} <span className="text-[10px] text-slate-500 font-normal">/ 100</span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            item.predikat === 'Sangat Baik'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : item.predikat === 'Baik'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              : item.predikat === 'Cukup'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          }`}>
                            {item.predikat}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="px-2.5 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 border border-blue-500/30 hover:border-blue-400 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-sm"
                              title="Edit Data Responden IKM"
                            >
                              <Pencil className="w-3.5 h-3.5 text-blue-400" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingItem(item)}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-500/30 hover:border-rose-400 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shadow-sm"
                              title="Hapus Data Responden IKM"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-950/90 font-bold border-t border-slate-700 text-white">
                    <tr>
                      <td colSpan={4} className="py-3 px-3 text-right text-xs">
                        RATA-RATA NILAI ({filteredList.length} RESPONDEN):
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.pernyataan1, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.pernyataan2, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.pernyataan3, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.pernyataan4, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.pernyataan5, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-400 text-base">
                        {filteredList.length > 0 ? (filteredList.reduce((a, c) => a + c.totalNilai, 0) / filteredList.length).toFixed(1) : 0}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="text-emerald-300 text-xs">
                          {getPredikat(filteredList.length > 0 ? filteredList.reduce((a, c) => a + c.totalNilai, 0) / filteredList.length : 0)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-slate-500 text-xs font-normal">
                        -
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

        </div>
        ) : (
          <div className="max-w-xl mx-auto my-12 p-8 bg-slate-900 border border-amber-500/40 rounded-3xl text-center shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center mb-4">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-white">
              Akses Rekap IKM Khusus Administrator Bapenda
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Tabel rekapitulasi nilai responden, rata-rata skor per pernyataan, dan dokumen cetak hasil survei Indeks Kepuasan Masyarakat hanya dapat diakses oleh akun dengan peran <strong>Admin Bapenda</strong>.
            </p>
            <div className="mt-6 flex items-center justify-center">
              <button
                onClick={() => setActiveSubTab('form')}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Kembali ke Form Survei
              </button>
            </div>
          </div>
        )
      )}

      {/* ======================================================== */}
      {/* MODAL CETAK & UNDUH PDF REKAP LAPORAN IKM RESMI PEMKAB HSU */}
      {/* ======================================================== */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-5xl w-full p-5 sm:p-7 shadow-2xl relative my-6 max-h-[94vh] overflow-y-auto">

            {/* Header Modal */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Printer className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    Cetak &amp; Unduh PDF Rekapitulasi Indeks Kepuasan Masyarakat (IKM)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Pilih ukuran kertas, orientasi, dan margin sebelum mencetak ke printer atau mengunduh file PDF.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pengaturan Ukuran Kertas Cetak */}
            <div className="mt-4 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-[11px] font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Ukuran Kertas</span>
                </label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as 'a4' | 'f4' | 'letter' | 'legal')}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="f4">F4 / Folio (215 × 330 mm)</option>
                  <option value="letter">Letter (216 × 279 mm)</option>
                  <option value="legal">Legal (216 × 356 mm)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                  Orientasi Kertas
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaperOrientation('portrait')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      paperOrientation === 'portrait'
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    Portrait
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperOrientation('landscape')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      paperOrientation === 'landscape'
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    Landscape
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                  Margin Halaman
                </label>
                <select
                  value={paperMarginMm}
                  onChange={(e) => setPaperMarginMm(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value={8}>Rapat (8 mm)</option>
                  <option value={12}>Standar (12 mm)</option>
                  <option value={16}>Lebar (16 mm)</option>
                </select>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
              <span>
                Pratinjau skala kertas: <strong className="text-emerald-400">{activePaperSpec.label}</strong> &bull; <strong className="text-white uppercase">{paperOrientation}</strong> ({activePaperWidthMm} × {activePaperHeightMm} mm)
              </span>
              <span>
                Margin: {paperMarginMm} mm &bull; Otomatis menyesuaikan lebar tabel
              </span>
            </div>

            {/* Area Lembar Kertas Cetak Putih (Pratinjau Sesuai Ukuran Kertas) */}
            <div className="my-4 bg-slate-950/60 p-3 sm:p-5 rounded-2xl border border-slate-800 overflow-x-auto">
              <div
                className="printable-area bg-white text-slate-900 mx-auto rounded-lg shadow-2xl font-serif text-xs transition-all"
                style={{
                  width: `${activePaperWidthMm}mm`,
                  minHeight: `${Math.min(activePaperHeightMm, 260)}mm`,
                  padding: `${paperMarginMm}mm`,
                }}
              >

                {/* Kop Surat Pemkab HSU & Bapenda */}
                <div className="border-b-4 border-double border-slate-900 pb-3 mb-4 text-center">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 leading-tight">
                    PEMERINTAH KABUPATEN HULU SUNGAI UTARA
                  </h2>
                  <h1 className="text-base font-black uppercase tracking-wide text-slate-950 my-1">
                    BADAN PENDAPATAN DAERAH (BAPENDA)
                  </h1>
                  <p className="text-[10px] text-slate-700 font-sans italic">
                    Jl. Basuki Rahmat No. 01, Amuntai &bull; Telp. (0527) 61234 &bull; Email: bapenda@hulusungaiutarakab.go.id &bull; Kodepos 71415
                  </p>
                </div>

                {/* Judul Dokumen Cetak */}
                <div className="text-center my-3 font-sans">
                  <h3 className="text-sm font-bold underline uppercase tracking-wide">
                    REKAPITULASI LAPORAN INDEKS KEPUASAN MASYARAKAT (IKM)
                  </h3>
                  <p className="text-[10px] text-slate-600 mt-1">
                    Periode Tahun Anggaran {new Date().getFullYear()} &bull; Total Responden: {filteredList.length} Orang
                  </p>
                </div>

                {/* Ringkasan Skor Angka */}
                <div className="my-3 p-2.5 bg-slate-100 rounded-lg border border-slate-300 font-sans text-xs">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="text-[10px] text-slate-600 block">Total Responden:</span>
                      <strong className="text-sm text-slate-900">{filteredList.length} Wajib Pajak</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-600 block">Rata-Rata Nilai IKM:</span>
                      <strong className="text-sm text-emerald-800">
                        {filteredAvgTotal.toFixed(1)} / 100
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-600 block">Mutu Pelayanan:</span>
                      <strong className="text-sm text-blue-900">
                        {filteredPredikat}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Tabel Cetak */}
                <table className={`w-full table-fixed break-words text-left border-collapse border border-slate-400 font-sans my-3 ${
                  paperOrientation === 'portrait' && (paperSize === 'a4' || paperSize === 'letter')
                    ? 'text-[9px]'
                    : 'text-[10px]'
                }`}>
                  <thead>
                    <tr className="bg-slate-200 text-slate-900 font-bold border-b border-slate-400 text-center">
                      <th className="border border-slate-400 p-1 w-[4.5%]">No</th>
                      <th className="border border-slate-400 p-1 text-left w-[17%]">Nama Responden</th>
                      <th className="border border-slate-400 p-1 text-left w-[18%]">Alamat</th>
                      <th className="border border-slate-400 p-1 text-left w-[19.5%]">Kegiatan / Layanan</th>
                      <th className="border border-slate-400 p-1 w-[5%]" title="P1: Prosedur">P1</th>
                      <th className="border border-slate-400 p-1 w-[5%]" title="P2: Respon">P2</th>
                      <th className="border border-slate-400 p-1 w-[5%]" title="P3: Keramahan">P3</th>
                      <th className="border border-slate-400 p-1 w-[5%]" title="P4: Sarana">P4</th>
                      <th className="border border-slate-400 p-1 w-[5%]" title="P5: Hasil">P5</th>
                      <th className="border border-slate-400 p-1 w-[6.5%]">Total</th>
                      <th className="border border-slate-400 p-1 w-[9.5%]">Predikat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredList.map((item, idx) => (
                      <tr key={item.id} className="border-b border-slate-300">
                        <td className="border border-slate-400 p-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-400 p-1 font-bold">{item.nama}</td>
                        <td className="border border-slate-400 p-1">{item.alamat}</td>
                        <td className="border border-slate-400 p-1">{item.kegiatan}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono">{item.pernyataan1}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono">{item.pernyataan2}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono">{item.pernyataan3}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono">{item.pernyataan4}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono">{item.pernyataan5}</td>
                        <td className="border border-slate-400 p-1 text-center font-mono font-bold">{item.totalNilai}</td>
                        <td className="border border-slate-400 p-1 text-center">{item.predikat}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200 font-bold border-t-2 border-slate-500">
                      <td colSpan={4} className="border border-slate-400 p-1 text-right">
                        RATA-RATA NILAI:
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono">
                        {filteredAvgP1.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono">
                        {filteredAvgP2.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono">
                        {filteredAvgP3.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono">
                        {filteredAvgP4.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono">
                        {filteredAvgP5.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center font-mono font-bold">
                        {filteredAvgTotal.toFixed(1)}
                      </td>
                      <td className="border border-slate-400 p-1 text-center">
                        {filteredPredikat}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Tanda Tangan Pejabat Pengesah */}
                <div className="flex justify-between items-center text-[10.5px] font-sans pt-5 mt-5 border-t border-slate-300">
                  <div className="text-center w-52">
                    <p>Mengetahui,</p>
                    <p className="font-bold">Kepala Bapenda Kab. HSU</p>
                    <div className="h-14"></div>
                    <p className="font-bold underline">H. SUPIAN, S.Sos, M.AP</p>
                    <p className="text-[9px] text-slate-600">NIP. 19740612 199803 1 004</p>
                  </div>

                  <div className="text-center w-52">
                    <p>Amuntai, {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p>
                    <p className="font-bold">Kabid Pendataan &amp; Penilaian</p>
                    <div className="h-14"></div>
                    <p className="font-bold underline">{currentUser?.name || 'Rija, S.STP, M.IP'}</p>
                    <p className="text-[9px] text-slate-600">NIP. {currentUser?.nip || '19880512 201001 1 003'}</p>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isGeneratingPdf}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-blue-950/40 cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <FileDown className="w-4 h-4" />
                <span>{isGeneratingPdf ? 'Membuat PDF...' : `Unduh PDF (${paperSize.toUpperCase()} ${paperOrientation === 'portrait' ? 'Portrait' : 'Landscape'})`}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer active:scale-95"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Sekarang (Printer / PDF)</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL EDIT DATA RESPONDEN SURVEI IKM */}
      {/* ======================================================== */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full p-6 sm:p-7 shadow-2xl relative my-8 max-h-[92vh] overflow-y-auto">
            
            {/* Header Modal Edit */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Edit Data Responden Survei IKM
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-[11px] text-blue-300 font-bold">
                      {editingItem.nomorResponden}
                    </span>
                    <span className="text-slate-500 text-xs">&bull;</span>
                    <span className="text-[11px] text-slate-400">
                      Tgl Survei: {editingItem.tanggalSurvey}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Edit */}
            <form onSubmit={handleSaveEdit} className="mt-5 space-y-6">
              
              {/* Identitas Responden */}
              <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-3.5">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-400" />
                  <span>Identitas Responden &amp; Layanan</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nama Lengkap Responden <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editNama}
                      onChange={(e) => setEditNama(e.target.value)}
                      placeholder="Nama lengkap responden"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Alamat Lengkap Responden <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editAlamat}
                      onChange={(e) => setEditAlamat(e.target.value)}
                      placeholder="Alamat responden"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nama Kegiatan / Jenis Layanan <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editKegiatan}
                      onChange={(e) => setEditKegiatan(e.target.value)}
                      placeholder="Contoh: Konsultasi PBB-P2"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nomor Kontak / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={editNomorKontak}
                      onChange={(e) => setEditNomorKontak(e.target.value)}
                      placeholder="08xx-xxxx-xxxx"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* 5 Pernyataan Evaluasi Pelayanan */}
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-amber-400" />
                    <span>Nilai 5 Butir Pernyataan Evaluasi (Maks 20 / Item)</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      Total: {editTotalNilai} / 100
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      editPredikat === 'Sangat Baik'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : editPredikat === 'Baik'
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                        : editPredikat === 'Cukup'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}>
                      {editPredikat}
                    </span>
                  </div>
                </div>

                {PERNYATAAN_IKM_CONFIG.map((pernyataan, idx) => {
                  const currentValue = editRatings[pernyataan.key];

                  return (
                    <div
                      key={pernyataan.id}
                      className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-extrabold text-blue-400 uppercase tracking-wider block">
                            Pernyataan {idx + 1}
                          </span>
                          <h5 className="text-xs font-bold text-white mt-0.5">
                            {pernyataan.title}
                          </h5>
                        </div>
                        <span className="shrink-0 px-2.5 py-0.5 rounded-lg text-[11px] font-bold font-mono bg-slate-900 border border-slate-700 text-blue-300">
                          {currentValue} / 20
                        </span>
                      </div>

                      {/* Emote Selector Buttons */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {OPSI_NILAI.map((opsi) => {
                          const isSelected = currentValue === opsi.nilai;

                          return (
                            <button
                              key={opsi.nilai}
                              type="button"
                              onClick={() => {
                                setEditRatings((prev) => ({
                                  ...prev,
                                  [pernyataan.key]: opsi.nilai,
                                }));
                              }}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                isSelected
                                  ? `${opsi.bgSelectedClass} ring-1 ring-emerald-500/50 scale-[1.02]`
                                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                              }`}
                            >
                              <span className="text-base select-none">{opsi.emoji}</span>
                              <div className="text-left">
                                <span className="text-[11px] font-bold block leading-none">{opsi.level}</span>
                                <span className="text-[9px] opacity-75 font-mono">{opsi.nilai}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Saran & Masukan */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Saran &amp; Masukan Perbaikan Pelayanan
                </label>
                <textarea
                  rows={2}
                  value={editSaranMasukan}
                  onChange={(e) => setEditSaranMasukan(e.target.value)}
                  placeholder="Saran dan masukan dari responden..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Live Preview Score Banner */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-950/40 via-slate-900 to-emerald-950/40 border border-blue-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    Kalkulasi Skor Baru Responden:
                  </span>
                  <span className="text-xs text-slate-300">
                    5 Pernyataan: P1 ({editRatings.pernyataan1}) + P2 ({editRatings.pernyataan2}) + P3 ({editRatings.pernyataan3}) + P4 ({editRatings.pernyataan4}) + P5 ({editRatings.pernyataan5})
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-emerald-400 font-mono">
                    {editTotalNilai} <span className="text-xs text-slate-400 font-normal">/ 100</span>
                  </div>
                  <span className="text-[11px] text-emerald-300 font-bold block">
                    {editPredikat}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-blue-950/40 cursor-pointer active:scale-95 transition-all"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL KONFIRMASI HAPUS RESPONDEN IKM */}
      {/* ======================================================== */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
          <div className="bg-slate-900 border border-rose-500/40 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            
            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Konfirmasi Hapus Responden
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tindakan ini akan menghapus data survei kepuasan masyarakat secara permanen.
                </p>
              </div>
            </div>

            {/* Target Item Summary Box */}
            <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 my-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">No. Responden:</span>
                <strong className="font-mono text-slate-200">{deletingItem.nomorResponden}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nama Responden:</span>
                <strong className="text-white">{deletingItem.nama}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Kegiatan / Layanan:</span>
                <span className="text-emerald-300">{deletingItem.kegiatan}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-800">
                <span className="text-slate-400">Total Nilai / Predikat:</span>
                <span className="font-mono font-bold text-amber-400">
                  {deletingItem.totalNilai} / 100 ({deletingItem.predikat})
                </span>
              </div>
            </div>

            <p className="text-[11px] text-rose-400/90 leading-relaxed mb-5">
              ⚠️ Data yang dihapus akan segera disinkronkan ke Firestore database dan mempengaruhi kalkulasi rata-rata indeks kepuasan masyarakat Bapenda Kabupaten HSU.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-rose-950/40 cursor-pointer active:scale-95 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Responden</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
