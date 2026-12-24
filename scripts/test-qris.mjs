import assert from 'node:assert/strict'
import {
  crc16CcittFalse,
  parseQrisInfo,
  buildDynamicQris,
  extractRupiahAmountsFromText,
  parseMacroDroidPayload,
} from '../src/lib/qris.js'

// 1. EMVCo static QRIS validation & merchant extraction
const baseBody =
  '00020101021126570011ID.DANA.WWW011893600915300000000102090000000010303UMI5204581253033605802ID5912MERCHANT ABC6007JAKARTA6105101106304'
const sampleStatic = baseBody + crc16CcittFalse(baseBody)
const info = parseQrisInfo(sampleStatic)
assert.equal(info.valid, true)
assert.equal(info.merchantName, 'MERCHANT ABC')
assert.equal(info.merchantCity, 'JAKARTA')

// 2. Dynamic QRIS locks exact amount (tag 54) & flips tag 01 -> 12 with valid CRC16
const dyn = buildDynamicQris(sampleStatic, 5137)
assert.ok(dyn.includes('010212'), 'Tag 01 must be 12 (dynamic)')
assert.ok(dyn.includes('54045137'), 'Tag 54 must lock exact amount 5137')
assert.equal(parseQrisInfo(dyn).valid, true, 'Dynamic QRIS CRC16 must validate')

// 3. Tampered CRC rejected
const tampered = dyn.slice(0, -1) + (dyn.endsWith('0') ? '1' : '0')
assert.equal(parseQrisInfo(tampered).valid, false, 'Tampered CRC must be rejected')

// 4. Real incoming Indonesian merchant notifications (DANA Bisnis, GoPay Merchant, ShopeePay, Bank)
const validIncomingCases = [
  ['Pembayaran QRIS sebesar Rp5.137 berhasil diterima', [5137]],
  ['Kamu baru saja menerima Rp 10.245,00 dari 081234567890', [10245]],
  ['Uang masuk sebesar IDR 2,189.00 melalui QRIS', [2189]],
  ['Saldo DANA Bisnis bertambah Rp 2.137 dari transaksi QRIS', [2137]],
  ['Saldo DANA kamu bertambah Rp5.211', [5211]],
  ['QRIS DANA Bisnis · Masuk Rp 5.137 (Sukses)', [5137]],
  ['Pembayaran Masuk - Nominal: Rp 2.199', [2199]],
  ['Transaksi QRIS Berhasil - Pembayaran senilai Rp 5.321', [5321]],
  ['Pembayaran Rp 2.137 berhasil masuk ke Saldo DANA Bisnis kamu', [2137]],
  ['Yey, kamu menerima pembayaran QRIS sebesar Rp 5.137 dari TOKO PROMO JAYA', [5137]],
]
for (const [sample, expected] of validIncomingCases) {
  const res = extractRupiahAmountsFromText(sample)
  assert.deepEqual(res.amounts, expected, `Failed incoming case: ${sample} -> ${JSON.stringify(res)}`)
}

// 5. Balance clause stripped so trailing account balance NEVER matches another buyer's order
assert.deepEqual(
  extractRupiahAmountsFromText(
    'Pembayaran QRIS Rp 2.137 berhasil diterima. Total saldo Anda Rp 10.245'
  ).amounts,
  [2137]
)
assert.deepEqual(
  extractRupiahAmountsFromText(
    'Dana masuk Rp5.137 ke DANA Bisnis. Sisa saldo Rp 150.000'
  ).amounts,
  [5137]
)
assert.deepEqual(
  extractRupiahAmountsFromText(
    'Pembayaran QRIS Rp 2.188 diterima. Saldo DANA Bisnis sekarang Rp 250.000'
  ).amounts,
  [2188]
)

// 6. Promo, cashback, non-incoming balance & outgoing notifications strictly rejected
const promoRes = extractRupiahAmountsFromText('Cashback Rp 2.150 khusus hari ini! Belanja sekarang!')
assert.deepEqual(promoRes.amounts, [])
assert.equal(promoRes.rejectedReason, 'promo')

const saldoOnlyRes = extractRupiahAmountsFromText('Saldo GoPay kamu sekarang Rp 5.137. Yuk top up!')
assert.deepEqual(saldoOnlyRes.amounts, [])
assert.equal(saldoOnlyRes.rejectedReason, 'not_incoming')

const outgoingRes = extractRupiahAmountsFromText('Transfer ke Budi sebesar Rp 5.137 berhasil')
assert.deepEqual(outgoingRes.amounts, [])
assert.equal(outgoingRes.rejectedOutgoing, true)
assert.equal(outgoingRes.rejectedReason, 'outgoing')

const otpRes = extractRupiahAmountsFromText('Kode OTP kamu 513789 jangan bagikan')
assert.deepEqual(otpRes.amounts, [])

// 7. MacroDroid broken multi-line / double-quote JSON fallback
const brokenMultiLineJson = `{"token":"qris_secret123456","title":"Pembayaran Diterima","text":"Kamu menerima Rp 2.137\ndari "BUDI" via QRIS","app":"GoPay Merchant"}`
const parsedBroken = parseMacroDroidPayload(brokenMultiLineJson, 'application/json')
assert.equal(parsedBroken.token, 'qris_secret123456')
assert.equal(parsedBroken.app, 'GoPay Merchant')
assert.ok(!parsedBroken.text.includes('qris_secret123456'), 'Token must be stripped from raw text log')
assert.deepEqual(extractRupiahAmountsFromText(parsedBroken.text).amounts, [2137])

// 8. MacroDroid plain text payload ([not_title] - [notification])
const plainPayload = parseMacroDroidPayload(
  'DANA Bisnis - Saldo DANA Bisnis bertambah Rp 5.211\nSisa saldo Rp 99.000',
  'text/plain'
)
assert.deepEqual(extractRupiahAmountsFromText(plainPayload.text).amounts, [5211])

// 9. Format asli notifikasi DANA Bisnis live ([notification] [not_text_big] duplikat)
const liveDana = parseMacroDroidPayload(
  JSON.stringify({
    token: 'qris_secret_abc123456',
    title: 'Pembayaran Masuk',
    text: 'Rp2.472 diterima di Toko Contoh.Rp2.472 diterima di Toko Contoh.',
    app: 'DANA',
  }),
  'application/json'
)
const liveParsed = extractRupiahAmountsFromText(`${liveDana.title} · ${liveDana.text}`)
assert.equal(liveParsed.rejectedReason, null)
assert.deepEqual(liveParsed.amounts, [2472])

// 10. Regression tests (Audit #9): outgoing QRIS purchase, cashback QRIS, sender-note underpayment, trailing balance leak
const outgoingQris1 = extractRupiahAmountsFromText(
  'Transaksi QRIS berhasil! Kamu berhasil membayar Rp 5.137 ke Warung Kopi'
)
assert.deepEqual(outgoingQris1.amounts, [])
assert.equal(outgoingQris1.rejectedReason, 'outgoing')

const outgoingQris2 = extractRupiahAmountsFromText(
  'Pembayaran QRIS ke Toko ABC sebesar Rp 5.137 berhasil'
)
assert.deepEqual(outgoingQris2.amounts, [])
assert.equal(outgoingQris2.rejectedReason, 'outgoing')

const promoQris = extractRupiahAmountsFromText('Cashback pembayaran QRIS cuma Rp 5.137 hari ini!')
assert.deepEqual(promoQris.amounts, [])
assert.equal(promoQris.rejectedReason, 'promo')

const underpaySpoof1 = extractRupiahAmountsFromText(
  'Pembayaran QRIS diterima Rp 100 dari BUDI Rp 10.245'
)
assert.deepEqual(underpaySpoof1.amounts, [])
assert.equal(underpaySpoof1.rejectedReason, 'amount_out_of_range')

const underpaySpoof2 = extractRupiahAmountsFromText(
  'Dana masuk Rp 500 dari BUDI catatan: Rp 10.245'
)
assert.deepEqual(underpaySpoof2.amounts, [500], 'Must ONLY return first primary amount, never fallback to spoofed Rp 10.245')

const balanceVariant = extractRupiahAmountsFromText(
  'Dana masuk Rp 5.137 dari QRIS. Saldo DANA Bisnis kamu sekarang Rp 10.245'
)
assert.deepEqual(balanceVariant.amounts, [5137])

console.log('ALL 25 DANA / GOPAY / QRIS SECURITY & ANTI-NYANGKUT TESTS PASSED!')
