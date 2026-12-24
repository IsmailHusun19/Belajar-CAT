import clsx from 'clsx'
import {
  Zap,
  BookOpen,
  Layers,
  Briefcase,
  CheckCircle2,
  XCircle,
  Crown,
} from 'lucide-react'
import Badge from './Badge.jsx'

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`
}

export function getTicketMenuTariffs(freeDrillLimit = 5) {
  return [
    {
      id: 'latihan-cepat',
      name: 'Latihan Cepat',
      costBadge: '0 Tiket',
      shortBadge: '0T',
      tone: 'accent',
      icon: Zap,
      shortDesc: `20 paket × 5 soal campuran (Free #1–#${freeDrillLimit}, Premium #1–#20)`,
      detailDesc: `5 soal campuran TWK/TIU/TKP. Free #1–#${freeDrillLimit} & Premium #1–#20 unlimited (0 tiket).`,
    },
    {
      id: 'latihan-subtes',
      name: 'Latihan Subtes',
      costBadge: '1 Tiket',
      shortBadge: '1T',
      tone: 'cyan',
      icon: BookOpen,
      shortDesc: 'TWK, TIU & TKP terpisah (30–45 soal · 3 paket)',
      detailDesc: 'Latihan fokus 1 subtes (TWK 30, TIU 35, atau TKP 45 soal) lengkap pembahasan & analisis.',
    },
    {
      id: 'tryout-skd',
      name: 'Tryout SKD',
      costBadge: '3 Tiket',
      shortBadge: '3T',
      tone: 'ok',
      icon: Layers,
      shortDesc: 'Simulasi penuh 110 soal standar CAT BKN (3 paket)',
      detailDesc: '110 soal penuh (100 menit atau Tanpa Waktu) + fitur Selesaikan Nanti & Analisis SiapCAT.',
    },
    {
      id: 'tryout-skb',
      name: 'Tryout SKB',
      costBadge: '3 Tiket',
      shortBadge: '3T',
      tone: 'ok',
      icon: Briefcase,
      shortDesc: '100 formasi kejurusan (100 soal kompetensi bidang)',
      detailDesc: '100 soal kompetensi bidang sesuai formasi pilihan + grafik progres per formasi.',
    },
  ]
}

export function TicketTariffGrid({ freeDrillLimit = 5, variant = 'cards', compact = false, className = '' }) {
  const items = getTicketMenuTariffs(freeDrillLimit)

  if (variant === 'strip') {
    return (
      <div
        className={clsx(
          'grid gap-4 rounded-2xl border border-line bg-surface p-5 text-xs sm:grid-cols-2 lg:grid-cols-4',
          className
        )}
      >
        {items.map((item) => (
          <div key={item.id} className="flex items-start gap-3">
            <span
              className={clsx(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-bold',
                item.tone === 'accent'
                  ? 'badge-tone-accent'
                  : item.tone === 'cyan'
                    ? 'badge-tone-cyan'
                    : 'badge-tone-ok'
              )}
            >
              {item.shortBadge}
            </span>
            <div className="min-w-0">
              <div className="font-bold text-fg">{item.name}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-muted">{item.shortDesc}</div>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className={clsx(
        'grid gap-2.5 sm:gap-3',
        compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
        className
      )}
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <div key={item.id} className="rounded-xl border border-line bg-canvas p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-fg">
                <Icon className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{item.name}</span>
              </span>
              <Badge tone={item.tone} className="shrink-0 whitespace-nowrap">
                {item.costBadge}
              </Badge>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{item.detailDesc}</p>
          </div>
        )
      })}
    </div>
  )
}

export default function TicketAccessComparison({
  freeDrillLimit = 5,
  minPrice = 2000,
  compact = false,
  showTariff = false,
}) {
  return (
    <div className="space-y-4">
      {showTariff && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold tracking-wide text-muted uppercase">
            Tarif Tiket per Menu Latihan &amp; Tryout
          </div>
          <TicketTariffGrid freeDrillLimit={freeDrillLimit} compact={compact} />
        </div>
      )}

      <div className={clsx('grid gap-3.5', compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2')}>
        {/* Akun Free */}
        <div className="rounded-xl border border-line bg-canvas p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-fg">Akun Free (Belum Premium)</span>
            <span className="font-mono text-xs font-bold text-muted">Rp 0</span>
          </div>
          <ul className="mt-3 space-y-2 text-muted">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <span>
                Gratis <strong className="text-fg">Latihan Cepat #1–#{freeDrillLimit}</strong> (5 soal campuran, 0 tiket unlimited)
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <span>Bebas pilih Mode Dengan Waktu (CAT BKN) atau Tanpa Waktu</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <span>
                <strong className="text-fg">Analisis SiapCAT</strong>, kunci jawaban &amp; penjelasan lengkap di setiap soalnya
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan" />
              <span>
                Akses pencarian, favorit, bandingkan &amp; statistik <strong className="text-fg">Cek Formasi</strong>
              </span>
            </li>
            <li className="flex items-start gap-2 text-faint">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bad" />
              <span>
                Latihan Cepat #{freeDrillLimit + 1}–#20, Latihan Subtes, Tryout SKD, Tryout SKB, Selesaikan Nanti &amp; Analisis Peluang Pelamar tergembok
              </span>
            </li>
          </ul>
        </div>

        {/* Akun Premium (Tiket Permanen) */}
        <div className="rounded-xl border border-ok/30 bg-ok/6 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-ok">
              <Crown className="h-3.5 w-3.5 shrink-0" />
              Akun Premium (Tiket Permanen)
            </span>
            <span className="font-mono text-xs font-bold text-ok tabular-nums">
              Mulai {formatRupiah(minPrice)}
            </span>
          </div>
          <ul className="mt-3 space-y-2 text-muted">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <span>
                <strong className="text-ok">Bonus Otomatis:</strong> Seluruh{' '}
                <strong className="text-fg">Latihan Cepat #1–#20</strong> terbuka &amp;{' '}
                <strong className="text-fg">unlimited (0 tiket)</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan" />
              <span>
                <strong className="text-fg">Latihan Subtes</strong> TWK, TIU &amp; TKP terpisah —{' '}
                <strong className="text-fg">1 Tiket/sesi</strong> (3 paket acak)
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <span>
                <strong className="text-fg">Tryout SKD</strong> (110 soal) &amp;{' '}
                <strong className="text-fg">Tryout SKB</strong> (100 formasi) —{' '}
                <strong className="text-fg">3 Tiket/sesi</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
              <span>
                Buka <strong className="text-fg">Analisis Peluang &amp; Pelamar Instansi</strong> (Ringan/Sedang/Ketat + %) di Cek Formasi
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <span>
                <strong className="text-fg">Analisis SiapCAT</strong>, fitur{' '}
                <strong className="text-fg">Selesaikan Nanti</strong> &amp; saldo tiket permanen tanpa masa hangus
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
