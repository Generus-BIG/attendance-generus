// Existing RPC messages and eligibility reasons are also used by older clients.
const messages: Record<string, string> = {
  'Akses Events ditolak': 'Events access denied.',
  'Formulir masih digunakan untuk acara %':
    'A linked event still uses this form.',
  'Akses ditolak': 'Access denied.',
  'Formulir tidak dapat dihapus': 'Cannot delete this form.',
  'Periksa nama, waktu, fitur, dan kebijakan acara':
    'Check event name, dates, features and policy.',
  'Absensi sedang diperbarui. Coba simpan kembali.':
    'Attendance is updating. Try saving again.',
  'Pilih formulir sumber yang tersedia': 'Select available attendance forms.',
  'Kebijakan sudah dikunci': 'The win policy is locked.',
  'Selesaikan undian terlebih dahulu': 'Finish the draw first.',
  'Permintaan tidak lengkap': 'Incomplete request.',
  'Data acara berubah. Periksa kembali sebelum menyimpan.':
    'The event changed. Review it before saving.',
  'Acara ini sudah selesai': 'This event has ended.',
  'Pilih acara': 'Select an event.',
  'Perubahan status tidak diizinkan': 'Invalid status change.',
  'Sesuaikan draft sebelum menambah PIC':
    'Refresh the draft before assigning a PIC.',
  'Peserta Sensus tidak aktif': 'This census record is inactive.',
  'Tindakan tidak tersedia': 'Action unavailable.',
  'Fitur tidak aktif': 'Feature disabled.',
  'Buka kunci sebelum mengubah pembagian': 'Unlock groups before editing.',
  'Pilih kumpulan FGD yang valid': 'Select an FGD pool.',
  'Jumlah kelompok % tidak valid (% peserta)':
    'Check group counts against eligible attendance.',
  'Belum ada peserta yang memenuhi syarat': 'No eligible participants yet.',
  'Lepaskan PIC kelompok yang akan dihapus terlebih dahulu':
    'Unassign PICs before removing their groups.',
  'Buat pembagian terlebih dahulu': 'Create groups first.',
  'Daftar hadir berubah. Sesuaikan draft terlebih dahulu':
    'Attendance changed. Refresh the draft first.',
  'PIC tidak tersedia': 'PIC unavailable.',
  'Lepaskan penugasan PIC sebelumnya':
    'Remove the previous PIC assignment first.',
  'Kelompok tujuan tidak sesuai': 'Incompatible destination group.',
  'Pasangan tukar tidak valid': 'Invalid swap.',
  'Mulai acara dan buat draft terlebih dahulu':
    'Start the event and create a draft first.',
  'Ganti PIC yang belum hadir atau sesuaikan peserta':
    'Replace absent PICs or refresh attendance.',
  'Lengkapi PIC setiap kelompok': 'Assign a PIC to every group.',
  'Lengkapi pembagian peserta terlebih dahulu':
    'Finish assigning participants first.',
  'Tindakan kelompok tidak valid': 'Invalid group action.',
  'Doorprize tidak aktif': 'Prize draws disabled.',
  'Periksa sesi, hadiah dan jumlah pemenang': 'Check prize and winner count.',
  'Mulai acara terlebih dahulu': 'Start the event first.',
  'Pemenang tidak memenuhi syarat. Tinjau atau undi ulang':
    'Winner no longer eligible. Review or redraw.',
  'Isi alasan undi ulang': 'Enter a reason for redrawing.',
  'Selesaikan undian sebelumnya': 'Resolve the previous draw first.',
  'Tidak ada kandidat tersisa': 'No candidates left.',
  'Hadiah sudah diundi': 'Prize already drawn.',
  'Jumlah kandidat tidak mencukupi': 'Not enough eligible candidates.',
  'Hadiah sudah selesai': 'Prize complete.',
  'Pilih durasi berbagi selama acara berlangsung':
    'Choose an expiry between 1 and 72 hours.',
  'PIN perlu 6–10 angka': 'Enter a PIN of 6 to 10 digits.',
  'Kosongkan materi GPN pada kelompok yang akan dihapus terlebih dahulu':
    'Clear materials before removing their groups.',
  'Pindahkan anggota sebelum mengurangi kelompok':
    'Move members before reducing group count.',
  'Materi hanya tersedia untuk kelompok GPN':
    'Only GPN groups can have materials.',
  'Maksimal 5.000 karakter per kolom': 'Limit each field to 5,000 characters.',
  'Periksa hadiah dan jumlah pemenang': 'Check prize and winner count.',
  'Siapkan kelompok GPN terlebih dahulu': 'Prepare the GPN groups first.',
  'Akses materi ditolak': 'Material access denied.',
  'Data berubah. Periksa kembali materi.': 'Data changed. Review the material.',
  'Acara asal tidak ditemukan': 'Source event not found.',
  'FGD dan Games bersamaan. Ganti PIC yang bertugas di kedua kegiatan.':
    'Assign different PICs for simultaneous activities.',
  'Belum hadir': 'Not checked in',
  Dikecualikan: 'Excluded',
  Panitia: 'Committee',
  Peserta: 'Participant',
  Kategori: 'Category',
  'Sudah terpilih untuk hadiah ini': 'Already selected for this prize',
  'Sudah menang': 'Already won',
}
export function eventMessage(message: string) {
  return (
    messages[message] ??
    (message.startsWith('Jumlah kelompok ')
      ? messages['Jumlah kelompok % tidak valid (% peserta)']
      : message)
  )
}
