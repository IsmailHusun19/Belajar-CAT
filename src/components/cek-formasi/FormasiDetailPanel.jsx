import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Star,
  GitCompareArrows,
  Users,
  BadgeCheck,
  CalendarRange,
  Wallet,
  MapPin,
  GraduationCap,
  FileText,
  ClipboardList,
  ExternalLink,
  MousePointerClick,
  X,
  Lock,
  Crown,
  Scale,
  TrendingUp,
  Loader2,
} from 'lucide-react'
import clsx from 'clsx'
import Badge from '../ui/Badge.jsx'
import { PELAMAR_BASIS } from '../../lib/cekFormasi/pelamar.js'
import { SSCASN_URL } from '../../lib/cekFormasi/dataset.js'
import { fmtDateOnly, fmtGaji, fmtNum, fmtUsia, getPersainganInfo, safeHtml } from '../../lib/cekFormasi/text.js'
import { UNKNOWN_PROVINSI } from '../../lib/cekFormasi/wilayah.js'

const STR_DOC = {
  id: 'tambahan-str',
  nama: 'Surat Tanda Register (STR) Tenaga Kesehatan',
  mandatory: 1,
}
const DISABILITAS_DOCS = [
  {
    id: 'tambahan-disabilitas',
    nama: 'Surat Keterangan Disabilitas dari Unit Kesehatan Pemerintah + Surat Disabilitas',
    jenis_formasi_nama: 'PENYANDANG DISABILITAS',
  },
  {
    id: 'tambahan-video-disabilitas',
    nama: 'Link Video Disabilitas',
    jenis_formasi_nama: 'PENYANDANG DISABILITAS',
  },
]

function StatTile({ icon: Icon, label, value, tone = 'default', className }) {
  return (
    <div
      className={clsx(
        'rounded-xl border px-3 py-2.5',
        tone === 'emerald'
          ? 'border-ok/25 bg-ok/8'
          : tone === 'amber'
            ? 'border-warn/25 bg-warn/8'
            : 'border-line bg-canvas',
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <Icon
          className={clsx(
            'h-3.5 w-3.5 shrink-0',
            tone === 'emerald' ? 'text-ok' : tone === 'amber' ? 'text-warn' : 'text-accent'
          )}
        />
        <span className="truncate text-[10px] font-semibold tracking-wide text-faint uppercase">{label}</span>
      </div>
      <div className="mt-1 text-xs leading-snug font-bold break-words text-fg tabular-nums sm:text-[13px]">
        {value}
      </div>
    </div>
  )
}

function rasioDesc(x) {
  const info = getPersainganInfo(x)
  return info ? info.desc : '-'
}

export default function FormasiDetailPanel({
  detail,
  loading,
  isPremium,
  isLoggedIn = true,
  isFav,
  toggleFav,
  inCompare,
  toggleCompare,
  onClose,
  onPickFilter,
  onOpenPelamarTab,
  inModal = false,
  headingId,
}) {
  const bodyRef = useRef(null)

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [detail?.uid])

  if (loading) {
    return (
      <div
        className={clsx(
          'relative flex min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center',
          !inModal && 'card min-h-[320px]'
        )}
      >
        {inModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="absolute top-3.5 right-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-elevated text-muted transition hover:text-fg"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
        <p className="text-xs text-muted">Memuat detail formasi...</p>
      </div>
    )
  }

  if (!detail) {
    return (
      <div
        className={clsx(
          'relative flex min-h-[260px] flex-col items-center justify-center gap-2 p-8 text-center',
          !inModal && 'card min-h-[320px]'
        )}
      >
        {inModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="absolute top-3.5 right-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-elevated text-muted transition hover:text-fg"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-elevated text-accent">
          <MousePointerClick className="h-6 w-6" />
        </span>
        <p className="mt-1 text-sm font-bold text-fg">Pilih formasi</p>
        <p className="max-w-xs text-xs leading-relaxed text-muted">
          Klik salah satu kartu formasi di sebelah kiri untuk melihat detail kebutuhan, gaji, kualifikasi pendidikan, dan persyaratan administrasi.
        </p>
      </div>
    )
  }

  const r = detail
  const persyaratan = [
    ...(Array.isArray(r.persyaratan) ? r.persyaratan : []),
    ...(r.is_butuh_str ? [STR_DOC] : []),
    ...(r.jenis_formasi === 'PENYANDANG DISABILITAS' ? DISABILITAS_DOCS : []),
  ]
  const pl = r.pelamar_detail
  const HeadingTag = inModal ? 'h1' : 'h2'

  return (
    <article
      className={clsx(
        'flex flex-col overflow-hidden',
        inModal ? 'min-h-0 flex-auto bg-surface' : 'card max-h-[calc(100dvh-6.5rem)]'
      )}
    >
      {/* Header */}
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-canvas px-4 py-3.5 sm:p-5">
        <div className="min-w-0 flex-1">
          <HeadingTag id={headingId} className="text-[15px] leading-snug font-bold text-fg sm:text-lg">
            {r.nama_jabatan}
          </HeadingTag>
          <button
            type="button"
            onClick={() => onPickFilter('instansi', r.instansi)}
            className="mt-0.5 cursor-pointer text-left text-xs font-semibold text-accent transition hover:underline sm:mt-1 sm:text-sm"
            title="Filter instansi ini"
          >
            {r.instansi}
          </button>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:mt-2.5">
            {r.rumpun && <Badge tone="indigo">{r.rumpun}</Badge>}
            {r.nama_event && <Badge tone="accent">{r.nama_event}</Badge>}
            {r.jenis_pengadaan && <Badge tone="neutral">{r.jenis_pengadaan}</Badge>}
            {r.is_butuh_str && <Badge tone="warn">Wajib STR</Badge>}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-elevated text-muted transition hover:text-fg lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </header>

      {/* Scrollable Body */}
      <div
        ref={bodyRef}
        className="min-h-0 flex-auto space-y-4 overflow-y-auto overscroll-contain p-4 pb-6 sm:space-y-5 sm:p-5"
      >
        {/* Action buttons */}
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={() => toggleFav(r.uid)}
            className={clsx(
              'inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition sm:min-h-[36px] sm:px-3 sm:text-xs',
              isFav
                ? 'border-warn/35 bg-warn/10 text-warn'
                : 'border-line bg-surface text-muted hover:border-warn/40 hover:text-fg'
            )}
          >
            <Star className="h-3.5 w-3.5 shrink-0" fill={isFav ? 'currentColor' : 'none'} />
            <span className="truncate sm:hidden">{isFav ? 'Tersimpan' : 'Favorit'}</span>
            <span className="hidden sm:inline">{isFav ? 'Tersimpan di Favorit' : 'Simpan Favorit'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(r.uid)}
            className={clsx(
              'inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition sm:min-h-[36px] sm:px-3 sm:text-xs',
              inCompare
                ? 'border-violet/35 bg-violet/10 text-violet'
                : 'border-line bg-surface text-muted hover:border-violet/40 hover:text-fg'
            )}
          >
            <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate sm:hidden">{inCompare ? 'Dipilih' : 'Bandingkan'}</span>
            <span className="hidden sm:inline">{inCompare ? 'Dibandingkan' : 'Bandingkan'}</span>
          </button>
          <a
            href={SSCASN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-1.5 text-[11px] font-semibold text-muted transition hover:border-line-strong hover:text-fg sm:min-h-[36px] sm:px-3 sm:text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate sm:hidden">SSCASN</span>
            <span className="hidden sm:inline">Portal SSCASN</span>
          </a>
        </div>

        {/* Core Stats */}
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
          <StatTile icon={Users} label="Kebutuhan" value={`${fmtNum(r.jumlah)} orang`} />
          <StatTile icon={CalendarRange} label="Rentang Usia" value={fmtUsia(r.usia_min, r.usia_max)} />
          <StatTile icon={BadgeCheck} label="Jenis Formasi" value={r.jenis_formasi || '-'} />
          <StatTile icon={Wallet} label="Estimasi Gaji" value={fmtGaji(r.gaji_min, r.gaji_max)} />
        </div>

        {/* Pelamar Instansi — PREMIUM ONLY */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-fg uppercase">
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-ok" />
              Jumlah Pelamar &amp; Persaingan
            </h3>
            <Badge tone={isPremium ? 'ok' : 'warn'} className="shrink-0">
              {isPremium ? <Crown className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
              {isPremium ? 'Premium Aktif' : 'Khusus Premium'}
            </Badge>
          </div>

          {!isPremium ? (
            <div className="relative overflow-hidden rounded-2xl border border-warn/30 bg-warn/8 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warn/25 bg-surface text-warn">
                  <Lock className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-fg sm:text-sm">
                    Cek Berapa yang Sudah Melamar
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {r.has_pelamar_instansi
                      ? `Data jumlah pelamar, submit, rasio persaingan, dan perkiraan saat penutupan untuk ${r.instansi} sudah tersedia.`
                      : 'Aktifkan akun Premium untuk melihat data jumlah pelamar, rasio persaingan antar instansi, dan instansi paling sepi pelamar.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Link
                      to={isLoggedIn ? '/tiket' : '/'}
                      className="btn-primary min-h-[36px] px-3.5 py-1.5 text-xs"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      {isLoggedIn ? 'Aktifkan Premium (Mulai Rp 2.000)' : 'Masuk & Aktifkan Premium'}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : pl ? (
            <div className="space-y-2.5 rounded-2xl border border-ok/25 bg-ok/6 p-3.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <StatTile
                  icon={Users}
                  tone="emerald"
                  label="Pelamar / Submit Instansi"
                  value={`${fmtNum(pl.pelamar)} / ${pl.submit === null ? '–' : fmtNum(pl.submit)}`}
                />
                <StatTile
                  icon={Scale}
                  tone="emerald"
                  label={`Tingkat Persaingan (${PELAMAR_BASIS[r.pelamar_basis]?.short ?? 'pelamar'})`}
                  value={rasioDesc(pl.rasio) + (pl.basisFallback ? ' *' : '')}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Data direkap kembali dari rilis resmi <strong className="text-fg">Instagram BKN</strong>. Angka di atas adalah total pelamar tingkat instansi{' '}
                <strong className="text-fg">{r.instansi}</strong> ({fmtNum(pl.kebutuhan)} kebutuhan),{' '}
                <strong className="text-fg">bukan per jabatan/formasi</strong> — sehingga peluang formasi ini bersifat perkiraan dari total pelamar instansi tersebut. Rekap terakhir{' '}
                <strong className="text-fg">
                  {fmtDateOnly(pl.latest?.tanggal)}
                  {pl.latest?.jam ? ` ${pl.latest.jam}` : ''}
                </strong>
                {pl.latest?.sumber ? ` (${pl.latest.sumber})` : ''} · {pl.history?.length || 1} rekap.
                {pl.rate?.pelamar !== null && pl.rate?.pelamar !== undefined && (
                  <>
                    {' '}
                    Laju ±{fmtNum(Math.round(pl.rate.pelamar))} pelamar/hari → perkiraan saat penutupan{' '}
                    <strong className="text-ok">±{fmtNum(pl.tutup?.pelamar)}</strong> pelamar
                    {pl.tutup?.submit !== null ? ` (submit ±${fmtNum(pl.tutup.submit)})` : ''}.
                  </>
                )}
              </p>
              {onOpenPelamarTab && (
                <button
                  type="button"
                  onClick={onOpenPelamarTab}
                  className="cursor-pointer text-xs font-semibold text-accent transition hover:underline"
                >
                  Lihat peringkat pelamar semua instansi →
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-3.5 py-3 text-xs text-muted">
              Belum ada rekap pelamar yang diinput admin untuk <strong className="text-fg">{r.instansi}</strong>.
            </div>
          )}
        </section>

        {/* Lokasi */}
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-fg uppercase">
            <MapPin className="h-3.5 w-3.5 text-cyan" />
            Lokasi Penempatan
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {r.provinsi === UNKNOWN_PROVINSI ? (
              <Badge tone="neutral">Pusat / Nasional</Badge>
            ) : (
              <button
                type="button"
                onClick={() => onPickFilter('provinsi', r.provinsi)}
                className="cursor-pointer rounded-lg border border-cyan/25 bg-cyan/10 px-2.5 py-1 text-[11px] font-semibold text-cyan transition hover:bg-cyan/15"
                title="Filter provinsi ini"
              >
                {r.provinsi}
              </button>
            )}
            {r.kabkota && <Badge tone="neutral">{r.kabkota}</Badge>}
          </div>
          <p className="text-xs leading-relaxed text-muted">{r.lokasi_formasi || '-'}</p>
        </section>

        {/* Kualifikasi Pendidikan */}
        {Array.isArray(r.pendidikan_list) && r.pendidikan_list.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-fg uppercase">
                <GraduationCap className="h-3.5 w-3.5 text-violet" />
                Kualifikasi Pendidikan
              </h3>
              <Badge tone="indigo">{r.pendidikan_list.length}</Badge>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.pendidikan_list.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPickFilter('pendidikan', p)}
                  title="Filter formasi dengan jurusan ini"
                  className="max-w-full cursor-pointer rounded-lg border border-line bg-canvas px-2.5 py-1 text-left text-[11px] font-medium break-words text-muted transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent"
                >
                  {p}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Deskripsi Pekerjaan */}
        {r.jobdesc && (
          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-fg uppercase">
              <FileText className="h-3.5 w-3.5 text-accent" />
              Deskripsi Pekerjaan
            </h3>
            <p className="whitespace-pre-line rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-muted">
              {r.jobdesc}
            </p>
          </section>
        )}

        {/* Persyaratan Administrasi SSCASN */}
        {persyaratan.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-fg uppercase">
                <ClipboardList className="h-3.5 w-3.5 text-ok" />
                Persyaratan Administrasi SSCASN
              </h3>
              <Badge tone="ok">{persyaratan.length} dokumen</Badge>
            </div>
            <ol className="space-y-2">
              {persyaratan.map((p, idx) => (
                <li
                  key={p.id || idx}
                  className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas p-3 text-xs"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-[10px] font-bold text-accent tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      className="leading-relaxed break-words [overflow-wrap:anywhere] text-muted [&_b]:text-fg [&_strong]:text-fg"
                      dangerouslySetInnerHTML={{ __html: safeHtml(p.nama) }}
                    />
                    {p.jenis_formasi_nama ? (
                      <Badge tone="warn">Khusus formasi {p.jenis_formasi_nama}</Badge>
                    ) : (
                      Number(p.mandatory) === 1 && <Badge tone="accent">{p.wajib_label || 'Wajib'}</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* Footer khusus modal mobile/tablet agar bingkai bawah & tombol tutup selalu jelas */}
      {inModal && onClose && (
        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-canvas px-4 py-2.5 sm:px-5">
          <span className="text-[11px] text-faint">Gulir ke bawah untuk lokasi &amp; syarat</span>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost min-h-[34px] shrink-0 px-3.5 py-1 text-xs"
          >
            Tutup
          </button>
        </footer>
      )}
    </article>
  )
}
