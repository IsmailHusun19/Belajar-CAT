/**
 * Utilitas QRIS EMVCo (Static → Dynamic nominal terkunci) + Parser Nominal Notifikasi HP (MacroDroid).
 * Dipakai bersama oleh Cloudflare Worker (server) dan UI Admin/Peserta (frontend).
 */

export function crc16CcittFalse(str) {
  let crc = 0xffff
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff
      } else {
        crc = (crc << 1) & 0xffff
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function parseEmvTlv(raw) {
  const s = String(raw || '').trim()
  if (!s || s.length < 20) return null
  const fields = []
  let idx = 0
  while (idx < s.length) {
    if (idx + 4 > s.length) return null
    const tag = s.slice(idx, idx + 2)
    const lenStr = s.slice(idx + 2, idx + 4)
    if (!/^\d{2}$/.test(lenStr)) return null
    const len = Number(lenStr)
    const valStart = idx + 4
    const valEnd = valStart + len
    if (valEnd > s.length) return null
    fields.push({ tag, value: s.slice(valStart, valEnd) })
    idx = valEnd
  }
  return fields
}

function serializeTlvField(tag, value) {
  const val = String(value)
  if (val.length > 99) throw new Error(`Field TLV ${tag} terlalu panjang.`)
  return `${tag}${String(val.length).padStart(2, '0')}${val}`
}

/**
 * Validasi string QRIS (EMVCo Indonesia) dan ekstrak info merchant (tag 59 & 60).
 */
export function parseQrisInfo(raw) {
  const clean = String(raw || '').trim().replace(/[\r\n]+/g, '')
  if (!clean) return { valid: false, error: 'String QRIS kosong.' }
  if (!clean.startsWith('000201')) {
    return { valid: false, error: 'String QRIS harus diawali dengan "000201".' }
  }

  const fields = parseEmvTlv(clean)
  if (!fields || fields.length < 4) {
    return { valid: false, error: 'Struktur TLV QRIS tidak valid atau terpotong.' }
  }

  const lastField = fields[fields.length - 1]
  if (lastField.tag === '63' && lastField.value.length === 4) {
    const bodyWithoutCrc = clean.slice(0, -4)
    const expectedCrc = crc16CcittFalse(bodyWithoutCrc)
    if (lastField.value.toUpperCase() !== expectedCrc) {
      return { valid: false, error: 'Checksum CRC16 QRIS tidak valid. Pastikan seluruh teks QRIS tersalin utuh.' }
    }
  } else {
    return { valid: false, error: 'Tag checksum CRC (6304) QRIS tidak ditemukan di akhir string.' }
  }

  const country = fields.find((f) => f.tag === '58')?.value || ''
  const merchantName = fields.find((f) => f.tag === '59')?.value || 'Merchant QRIS'
  const merchantCity = fields.find((f) => f.tag === '60')?.value || ''
  const currency = fields.find((f) => f.tag === '53')?.value || ''

  if (country && country !== 'ID') {
    return { valid: false, error: `Kode negara QRIS (${country}) bukan Indonesia (ID).` }
  }
  if (currency && currency !== '360') {
    return { valid: false, error: `Kode mata uang QRIS (${currency}) bukan IDR (360).` }
  }

  return {
    valid: true,
    payload: clean,
    merchantName: merchantName.trim() || 'Merchant QRIS',
    merchantCity: merchantCity.trim(),
    fields,
  }
}

/**
 * Konversi QRIS statis menjadi QRIS Dinamis dengan nominal IDR terkunci (tag 01=12, tag 54=nominal, CRC16 baru).
 */
export function buildDynamicQris(staticPayload, amountIdr) {
  const info = parseQrisInfo(staticPayload)
  if (!info.valid) {
    throw new Error(info.error || 'String QRIS tidak valid.')
  }

  const amountInt = Math.round(Number(amountIdr))
  if (!Number.isFinite(amountInt) || amountInt < 100 || amountInt > 99_999_999) {
    throw new Error('Nominal QRIS harus antara Rp 100 hingga Rp 99.999.999.')
  }
  const amountStr = String(amountInt)

  // Buang tag 54 & 63 lama, ubah tag 01 jadi '12' (dynamic), lalu sisipkan tag 54 tepat sebelum tag 58
  const withoutCrcAndAmt = info.fields.filter((f) => f.tag !== '63' && f.tag !== '54')
  let hasTag01 = false
  const updated = withoutCrcAndAmt.map((f) => {
    if (f.tag === '01') {
      hasTag01 = true
      return { tag: '01', value: '12' }
    }
    return f
  })
  if (!hasTag01) {
    updated.splice(1, 0, { tag: '01', value: '12' })
  }

  const idx58 = updated.findIndex((f) => f.tag === '58')
  const amtField = { tag: '54', value: amountStr }
  if (idx58 >= 0) {
    updated.splice(idx58, 0, amtField)
  } else {
    updated.push(amtField)
  }

  const body = updated.map((f) => serializeTlvField(f.tag, f.value)).join('') + '6304'
  const crc = crc16CcittFalse(body)
  return body + crc
}

const OUTGOING_HINTS =
  /\b(transfer\s+ke|kirim\s+(?:uang|saldo|dana)\s+ke|berhasil\s+(?:mengirim|membayar|bayar|transfer)|kamu\s+(?:berhasil\s+)?(?:membayar|bayar)|pembayaran\s+(?:qris\s+)?ke|bayar\s+(?:qris\s+)?ke|pembelian\s+(?:di|ke)|belanja\s+(?:di|ke)|penarikan|tarik\s+(?:saldo|dana|tunai)|uang\s+keluar|saldo\s+keluar|mutasi\s+debit|debit\s+sebesar|kode\s+otp|otp\s*:)\b/i

const PROMO_HINTS =
  /\b(promo|cashback|diskon|discount|voucher|kupon|hadiah|undian|gratis\s+ongkir|hemat\s+(?:hingga|sampai)|dapatkan\s+(?:hingga|sampai)|cuma\s+rp|hanya\s+rp|mulai\s+dari\s+rp|top\s*up\s+sekarang|yuk\s+jajan|belanja\s+sekarang)\b/i

// Sinyal kuat transaksi uang masuk asli (tidak termasuk frasa ambigu seperti "pembayaran qris" saja)
const STRONG_INCOMING_TX =
  /\b(diterima|menerima|terima\s+(?:pembayaran|dana|uang|saldo|rp|idr)|dana\s+masuk|uang\s+masuk|transaksi\s+masuk|pembayaran\s+masuk|berhasil\s+masuk|masuk\s+(?:rp\.?|idr|sebesar|ke\s+(?:saldo|rekening|dana|gopay|merchant))|bertambah\s+(?:rp\.?|idr|sebesar)|saldo\s+(?:dana|gopay|merchant|bisnis|anda|kamu)?\s*(?:bisnis\s+)?(?:bertambah|telah\s+ditambahkan)|transaksi\s+qris\s+(?:masuk|diterima)|qris\s+(?:masuk|diterima)|payment\s+received|mutasi\s+kredit|kredit\s+sebesar|credited)\b/i

const INCOMING_HINTS =
  /\b(diterima|menerima|terima\s+(?:pembayaran|dana|uang|saldo|rp|idr)|dana\s+masuk|uang\s+masuk|transaksi\s+masuk|pembayaran\s+masuk|berhasil\s+masuk|masuk\s+(?:rp\.?|idr|sebesar|ke\s+(?:saldo|rekening|dana|gopay|merchant))|bertambah|ditambahkan|pembayaran\s+qris|transaksi\s+qris\s+(?:berhasil|sukses|masuk|diterima)|qris\s+(?:berhasil|sukses|masuk|diterima)|pembayaran\s+(?:berhasil|sukses|dari|sebesar|senilai|rp\.?|idr)|kamu\s+dapat\s+(?:rp\.?|idr)|payment\s+received|mutasi\s+kredit|kredit\s+sebesar|credited)\b/i

// Hapus HANYA klausa informasi sisa/total saldo (tidak menghapus "Saldo DANA Bisnis bertambah Rp 2.137")
const BALANCE_CLAUSE_REGEX =
  /\b(?:sisa\s+saldo|total\s+saldo|saldo\s+(?:akhir|saat\s+ini|sekarang|tersedia|terkini)|saldo\s+(?:anda|kamu|dana|gopay|merchant|bisnis)(?:\s+(?:bisnis|anda|kamu|saat\s+ini|sekarang|menjadi|tersedia|terkini|akhir)){0,3}\s*(?::|adalah)?\s*(?:rp\.?|idr))\b[^.;\n]*/gi

/**
 * Parse angka nominal Rupiah mentah (integer) tanpa membuang angka kecil secara diam-diam.
 */
function parseRawRupiahNumberToken(rawToken) {
  let s = String(rawToken || '').trim()
  if (!s) return null

  if (/,\d{2}$/.test(s)) {
    s = s.slice(0, -3)
  } else if (/\.\d{2}$/.test(s) && (!s.includes('.') || s.split('.').length <= 2 || s.includes(','))) {
    if (s.includes(',') || /^\d+\.\d{2}$/.test(s)) {
      s = s.slice(0, -3)
    }
  }

  const digits = s.replace(/[.,\s]/g, '')
  if (!/^\d{1,10}$/.test(digits)) return null
  const num = Number(digits)
  return Number.isFinite(num) ? num : null
}

/**
 * Ekstrak kandidat nominal Rupiah (integer) dari teks notifikasi HP (GoPay Merchant, DANA Bisnis, ShopeePay, BCA/BRI/Mandiri/SeaBank).
 * - Selalu menolak transaksi keluar/debit (OUTGOING_HINTS) tanpa syarat
 * - Menolak iklan/promo (PROMO_HINTS) bila bukan transaksi kredit eksplisit
 * - Hanya mengambil nominal transaksi PERTAMA (anti injeksi nominal di nama/catatan pengirim & anti bocor saldo)
 */
export function extractRupiahAmountsFromText(rawText) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim()
  if (!text) return { amounts: [], rejectedOutgoing: false, rejectedReason: null }

  // Tolak mutlak transaksi keluar / belanja QRIS / OTP sebelum mengecek sinyal masuk
  if (OUTGOING_HINTS.test(text)) {
    return { amounts: [], rejectedOutgoing: true, rejectedReason: 'outgoing' }
  }

  const hasStrongIncoming = STRONG_INCOMING_TX.test(text)
  if (PROMO_HINTS.test(text) && !hasStrongIncoming) {
    return { amounts: [], rejectedOutgoing: false, rejectedReason: 'promo' }
  }

  const hasIncoming = hasStrongIncoming || INCOMING_HINTS.test(text)
  if (!hasIncoming) {
    return { amounts: [], rejectedOutgoing: false, rejectedReason: 'not_incoming' }
  }

  const cleanedForAmounts = text
    .replace(BALANCE_CLAUSE_REGEX, ' ')
    .replace(/\b(?:catatan|berita|pesan|keterangan|note|memo)\s*[:\-].*$/i, ' ')
  const regex = /(?:rp\.?|idr)\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?|[0-9]{1,9}(?:[.,][0-9]{2})?)/gi
  const firstMatch = regex.exec(cleanedForAmounts)
  if (!firstMatch) {
    return { amounts: [], rejectedOutgoing: false, rejectedReason: null }
  }

  const firstVal = parseRawRupiahNumberToken(firstMatch[1])
  if (firstVal === null || firstVal < 500 || firstVal > 100_000_000) {
    return { amounts: [], rejectedOutgoing: false, rejectedReason: 'amount_out_of_range' }
  }

  return { amounts: [firstVal], rejectedOutgoing: false, rejectedReason: null }
}

/**
 * Parse body HTTP MacroDroid secara tahan banting terhadap newline mentah / tanda kutip di [notification].
 */
export function parseMacroDroidPayload(rawBody, contentType = '') {
  const raw = String(rawBody || '')
  const ct = String(contentType || '').toLowerCase()

  if (ct.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(raw)
    const obj = Object.fromEntries(params.entries())
    return {
      token: String(obj.token || '').trim(),
      title: String(obj.title || '').trim(),
      text: String(obj.text || obj.message || obj.body || '').trim(),
      app: String(obj.app || obj.package || '').trim(),
      amount: obj.amount !== undefined && obj.amount !== '' ? Number(obj.amount) : null,
    }
  }

  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return {
        token: String(parsed.token || '').trim(),
        title: String(parsed.title || '').trim(),
        text: String(parsed.text || parsed.message || parsed.body || '').trim(),
        app: String(parsed.app || parsed.package || '').trim(),
        amount: parsed.amount !== undefined && parsed.amount !== '' ? Number(parsed.amount) : null,
      }
    }
  } catch {
    // JSON rusak (mis. teks notifikasi dari MacroDroid mengandung baris baru mentah atau tanda kutip ")
  }

  const tokenMatch = raw.match(/"token"\s*:\s*"([^"\r\n]{8,128})"/)
  const extractedToken = tokenMatch ? tokenMatch[1].trim() : ''
  const appMatch = raw.match(/"app"\s*:\s*"([^"\r\n]{1,60})"/)
  const sanitizedText = raw
    .replace(/"token"\s*:\s*"[^"\r\n]*"/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim()

  return {
    token: extractedToken,
    title: '',
    text: sanitizedText,
    app: appMatch ? appMatch[1].trim() : '',
    amount: null,
  }
}
