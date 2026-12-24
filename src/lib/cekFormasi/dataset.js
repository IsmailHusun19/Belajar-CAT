/**
 * Parser dataset SSCASN & penyiapan payload normalisasi untuk upload chunked ke Cloudflare D1.
 */
import { jenjangOf, norm, splitPendidikan, toNum } from './text.js'
import { UNKNOWN_PROVINSI, detectWilayah } from './wilayah.js'
import { rumpunOf } from './rumpun.js'

export const SSCASN_URL = 'https://sscasn.bkn.go.id/daftar-formasi/'

export const CONSOLE_SNIPPET = `(async () => {
  const dbs = indexedDB.databases ? await indexedDB.databases() : null;
  if (dbs && !dbs.some((d) => d.name === 'portal-sscasn')) return console.warn('Cache SSCASN belum ada. Buka halaman Daftar Formasi & klik event dulu, lalu jalankan lagi.');
  const db = await new Promise((ok, fail) => {
    const r = indexedDB.open('portal-sscasn');
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  if (!db.objectStoreNames.contains('kv')) return console.warn('Cache SSCASN belum ada. Buka/klik event di halaman Daftar Formasi dulu.');
  const st = db.transaction('kv').objectStore('kv');
  const get = (q) => new Promise((ok) => { q.onsuccess = () => ok(q.result); });
  const [keys, vals] = await Promise.all([get(st.getAllKeys()), get(st.getAll())]);
  const data = [];
  keys.forEach((k, i) => {
    if (!String(k).startsWith('formasi-cache:')) return;
    try { data.push(...(JSON.parse(vals[i]).data || [])); } catch (e) {}
  });
  if (!data.length) return console.warn('Belum ada data formasi di cache. Klik tab event di halaman SSCASN, tunggu daftar muncul, lalu jalankan lagi.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ error: false, data })], { type: 'application/json' }));
  a.download = 'sscasn-formasi-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  console.log('Selesai: ' + data.length + ' formasi diunduh sebagai ' + a.download);
})();`

const BROAD_PEND = /SEMUA (JURUSAN|PROGRAM|PRODI|BIDANG)|SEDERAJAT|SEGALA JURUSAN|SELURUH (JURUSAN|PROGRAM)/
const BROAD_WEIGHT = 1000

export function recordKey(r, i = 0) {
  const id = r?.id ?? r?.formasi_id
  if (id !== undefined && id !== null && id !== '') return `${r.event_id ?? '-'}::${id}`
  return `${r.event_id ?? '-'}::${r.instansi}|${r.nama_jabatan}|${r.lokasi_formasi}|${r.jenis_formasi}|${i}`
}

const isRecord = (x) => x && typeof x === 'object' && 'nama_jabatan' in x
const isEvent = (x) => x && typeof x === 'object' && x.event_id && x.nama_event && !('nama_jabatan' in x)

function decodeBase64Utf8(b64) {
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(bytes)
}

function tryJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export function parseInput(text) {
  const out = { records: [], events: [], datasets: [], messages: [] }
  const trimmed = String(text ?? '').trim().replace(/^\uFEFF/, '')
  if (!trimmed) {
    out.messages.push('Teks kosong.')
    return out
  }
  const json = tryJson(trimmed)
  if (json === undefined) {
    out.messages.push('Format bukan JSON valid. Pastikan file atau teks adalah hasil ekspor/respons SSCASN.')
    return out
  }
  collect(json, out, null, 0)
  return out
}

function collect(obj, out, urlEventId, depth) {
  if (!obj || depth > 4) return
  if (Array.isArray(obj)) {
    for (const x of obj) {
      if (isRecord(x)) out.records.push(urlEventId && !x.event_id ? { ...x, event_id: urlEventId } : x)
      else if (isEvent(x)) out.events.push(x)
    }
    return
  }
  if (typeof obj !== 'object') return

  if (Array.isArray(obj.records) && (obj.app === 'cek-formasi' || obj.events)) {
    out.datasets.push(obj)
    return
  }

  if (obj.log && Array.isArray(obj.log.entries)) {
    for (const entry of obj.log.entries) {
      const url = entry?.request?.url ?? ''
      const m = url.match(/\/portal\/api\/(spf|event)(?:\/([^/?#]+))?/)
      if (!m) continue
      const content = entry?.response?.content
      if (!content?.text) continue
      const body = content.encoding === 'base64' ? decodeBase64Utf8(content.text) : content.text
      const parsed = tryJson(body)
      if (parsed !== undefined) collect(parsed, out, m[1] === 'spf' && m[2] ? decodeURIComponent(m[2]) : null, depth + 1)
    }
    return
  }

  if (obj.error === true || obj.status === 'error') {
    out.messages.push(`Respons berisi pesan error: ${obj.message ?? 'tidak diketahui'}`)
  }
  if ('data' in obj) collect(obj.data, out, urlEventId, depth + 1)
}

/** Deteksi kolom jumlah pesaing bila suatu saat SSCASN menyertakannya langsung di record. */
const LULUS = /(lulus|verifikasi|memenuhi|(^|_)ms($|_))/i
const PELAMAR = /(pelamar|pendaftar|peserta|applicant|registrant)/i
const EXCLUDE = /(tms|tidak|gagal|^is_|_id$|^id_|persen|percent|kode)/i

function detectPesaingKey(records) {
  if (!records?.length) return null
  const step = Math.max(1, Math.floor(records.length / 1000))
  const stats = new Map()
  for (let i = 0; i < records.length; i += step) {
    const r = records[i]
    for (const key of Object.keys(r)) {
      if (EXCLUDE.test(key) || !(LULUS.test(key) || PELAMAR.test(key))) continue
      let s = stats.get(key)
      if (!s) stats.set(key, (s = { seen: 0, numeric: 0 }))
      s.seen++
      const v = r[key]
      if (v !== null && v !== '' && typeof v !== 'object' && toNum(v) !== null) s.numeric++
    }
  }
  const fields = []
  for (const [key, s] of stats) {
    if (s.numeric === 0 || s.numeric / s.seen < 0.8) continue
    fields.push({ key, kind: LULUS.test(key) ? 'lulus' : 'pelamar', numeric: s.numeric })
  }
  fields.sort((a, b) => (a.kind === b.kind ? b.numeric - a.numeric : a.kind === 'lulus' ? -1 : 1))
  return fields[0]?.key ?? null
}

function hashTextId(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `req-${(h >>> 0).toString(36)}`
}

/**
 * Siapkan array record mentah menjadi payload ringan terdeduplikasi untuk dikirim ke D1.
 */
export function prepareRecordsForUpload(rawRecords, eventNames = {}) {
  const pesaingKey = detectPesaingKey(rawRecords)
  const persyaratanMap = new Map()
  const seenUid = new Set()
  const rows = []
  const eventMap = new Map()

  for (let i = 0; i < rawRecords.length; i++) {
    const r = rawRecords[i]
    const uid = recordKey(r, i)
    if (seenUid.has(uid)) continue
    seenUid.add(uid)

    const eventId = String(r.event_id ?? '-')
    const namaEvent = String(r.nama_event || eventNames[eventId] || eventId)
    const jumlah = Math.max(0, toNum(r.jumlah) || 0)
    const gMin = toNum(r.penghasilan_min)
    const gMax = toNum(r.penghasilan_max)
    const gajiMax = Math.max(gMin || 0, gMax || 0) || null
    const pend = splitPendidikan(r.nama_pendidikan).map(norm)
    const jenjang = [...new Set(pend.map(jenjangOf).filter(Boolean))]
    const wil = detectWilayah(r.lokasi_formasi, r.instansi)
    const rumpun = rumpunOf(r.nama_jabatan)
    const jurusanCount = pend.reduce((n, p) => n + (BROAD_PEND.test(p) ? BROAD_WEIGHT : 1), 0) || BROAD_WEIGHT
    const pesaingVal = pesaingKey ? toNum(r[pesaingKey]) : null

    const reqIds = []
    if (Array.isArray(r.persyaratan)) {
      for (const p of r.persyaratan) {
        if (!p || !p.nama) continue
        const pid = String(p.id || hashTextId(`${p.nama}|${p.mandatory}|${p.jenis_formasi_nama || ''}`))
        reqIds.push(pid)
        if (!persyaratanMap.has(pid)) {
          persyaratanMap.set(pid, {
            id: pid,
            nama: String(p.nama),
            mandatory: Number(p.mandatory) === 1 ? 1 : 0,
            jenis_formasi_nama: p.jenis_formasi_nama ? String(p.jenis_formasi_nama) : null,
            wajib_label: p.wajib_label ? String(p.wajib_label) : null,
          })
        }
      }
    }

    const searchText = [
      r.nama_jabatan,
      r.instansi,
      r.lokasi_formasi,
      wil.kabkota,
      wil.provinsi === UNKNOWN_PROVINSI ? '' : wil.provinsi,
      r.nama_pendidikan,
      r.jenis_formasi,
      r.jenis_pengadaan,
      namaEvent,
    ]
      .filter(Boolean)
      .join(' | ')
      .toLowerCase()

    rows.push({
      uid,
      event_id: eventId,
      nama_event: namaEvent,
      instansi: String(r.instansi || '').trim(),
      jenis_pengadaan: String(r.jenis_pengadaan || '').trim(),
      jenis_formasi: String(r.jenis_formasi || '').trim(),
      jabatan_kode: String(r.jabatan_kode || '').trim(),
      nama_jabatan: String(r.nama_jabatan || '').trim(),
      rumpun,
      group_pendidikan: String(r.group_pendidikan || '').trim(),
      nama_pendidikan: String(r.nama_pendidikan || '').trim(),
      jenjang_tokens: jenjang.length ? `|${jenjang.join('|')}|` : '',
      pendidikan_tokens: pend.length ? `|${pend.join('|')}|` : '',
      lokasi_formasi: String(r.lokasi_formasi || '').trim(),
      provinsi: wil.provinsi,
      kabkota: wil.kabkota || '',
      jumlah,
      usia_min: toNum(r.usia_min),
      usia_max: toNum(r.usia_max),
      gaji_min: gMin,
      gaji_max: gajiMax,
      is_butuh_str: String(r.is_butuh_str) === '1' ? 1 : 0,
      is_disabilitas: String(r.is_disabilitas) === '1' ? 1 : 0,
      jurusan_count: jurusanCount,
      pesaing_count: pesaingVal !== null && pesaingVal >= 0 ? Math.round(pesaingVal) : null,
      jobdesc: String(r.jobdesc || '').trim(),
      persyaratan_ids_json: JSON.stringify(reqIds),
      search_text: searchText,
    })

    let ev = eventMap.get(eventId)
    if (!ev) {
      ev = { event_id: eventId, nama_event: namaEvent, total: 0, kebutuhan: 0 }
      eventMap.set(eventId, ev)
    }
    ev.total++
    ev.kebutuhan += jumlah
  }

  return {
    rows,
    persyaratan: [...persyaratanMap.values()],
    events: [...eventMap.values()],
    pesaingKey,
  }
}
