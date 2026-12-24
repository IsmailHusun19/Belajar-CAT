/**
 * Generator Kartu Skor PNG Siap Share (WA Status / IG Story 9:16 & Grup WA / Feed 1:1)
 * Khusus untuk Ujian Simulasi Penuh: SKD (110 soal) & SKB (100 soal).
 * Menggunakan Canvas 2D murni (tanpa dependensi eksternal).
 */

import { SKD } from '../config/exam.js'
import { formatDateShort, formatDurationHuman } from './shuffle.js'

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '')
  if (ctx.measureText(str).width <= maxWidth) return str
  let out = str
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out}…`
}

function drawPill(ctx, text, x, y, { bg, border, fg, font = '700 24px Inter, system-ui, sans-serif', padX = 24, height = 48, align = 'left' }) {
  ctx.save()
  ctx.font = font
  const tw = ctx.measureText(text).width
  const w = tw + padX * 2
  const drawX = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x

  drawRoundedRect(ctx, drawX, y, w, height, height / 2)
  ctx.fillStyle = bg
  ctx.fill()
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, drawX + w / 2, y + height / 2 + 1)
  ctx.restore()
  return { width: w, height }
}

export async function generateScoreCardPng({
  attempt,
  userName = 'Peserta CPNS',
  readinessStatus = null,
  format = 'story', // 'story' (1080x1920) | 'square' (1080x1080)
}) {
  if (!attempt || !['SKD', 'SKB'].includes(attempt.type)) {
    throw new Error('Kartu skor hanya tersedia untuk Ujian Simulasi Penuh (SKD & SKB).')
  }

  const isStory = format === 'story'
  const W = 1080
  const H = isStory ? 1920 : 1080
  const pad = 64

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  const isSkd = attempt.type === 'SKD'
  const isPositive = isSkd ? Boolean(attempt.passed) : Number(attempt.skala100 || 0) >= 75
  const isWarn = !isSkd && Number(attempt.skala100 || 0) >= 60 && Number(attempt.skala100 || 0) < 75

  // 1. Background Midnight-Slate + Ambient Radial Glows
  const bgGrad = ctx.createLinearGradient(0, 0, W, H)
  bgGrad.addColorStop(0, '#060a14')
  bgGrad.addColorStop(0.5, '#0d1527')
  bgGrad.addColorStop(1, '#070c17')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Subtle Grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)'
  ctx.lineWidth = 1
  for (let gx = 0; gx <= W; gx += 54) {
    ctx.beginPath()
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, H)
    ctx.stroke()
  }
  for (let gy = 0; gy <= H; gy += 54) {
    ctx.beginPath()
    ctx.moveTo(0, gy)
    ctx.lineTo(W, gy)
    ctx.stroke()
  }

  // Glows
  const glow1 = ctx.createRadialGradient(W * 0.18, H * 0.12, 10, W * 0.18, H * 0.12, 480)
  glow1.addColorStop(0, isPositive ? 'rgba(16, 185, 129, 0.24)' : 'rgba(99, 102, 241, 0.24)')
  glow1.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glow1
  ctx.fillRect(0, 0, W, H)

  const glow2 = ctx.createRadialGradient(W * 0.85, H * 0.82, 10, W * 0.85, H * 0.82, 460)
  glow2.addColorStop(0, 'rgba(56, 189, 248, 0.18)')
  glow2.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, W, H)

  // Top Accent Bar
  const topBar = ctx.createLinearGradient(0, 0, W, 0)
  topBar.addColorStop(0, '#6366f1')
  topBar.addColorStop(0.5, '#38bdf8')
  topBar.addColorStop(1, '#34d399')
  ctx.fillStyle = topBar
  ctx.fillRect(0, 0, W, 12)

  // 2. Header Brand
  let y = isStory ? 96 : 52

  // Brand icon box
  drawRoundedRect(ctx, pad, y, 64, 64, 18)
  const iconGrad = ctx.createLinearGradient(pad, y, pad + 64, y + 64)
  iconGrad.addColorStop(0, '#6366f1')
  iconGrad.addColorStop(0.5, '#0ea5e9')
  iconGrad.addColorStop(1, '#10b981')
  ctx.fillStyle = iconGrad
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 24px Inter, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('CAT', pad + 32, y + 33)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#f8fafc'
  ctx.font = '800 32px Inter, system-ui, sans-serif'
  ctx.fillText('SiapCAT', pad + 82, y + 4)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 20px Inter, system-ui, sans-serif'
  ctx.fillText('Simulasi CAT CPNS · siapcat.my.id', pad + 82, y + 42)

  // Type Pill (Right)
  drawPill(ctx, isSkd ? 'SIMULASI SKD FULL' : 'SIMULASI SKB', W - pad, y + 8, {
    bg: isSkd ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.16)',
    border: isSkd ? 'rgba(56, 189, 248, 0.5)' : 'rgba(52, 211, 153, 0.5)',
    fg: isSkd ? '#7dd3fc' : '#6ee7b7',
    font: '800 20px Inter, system-ui, sans-serif',
    padX: 22,
    height: 46,
    align: 'right',
  })

  y += isStory ? 116 : 92

  // 3. Participant Info
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '700 20px Inter, system-ui, sans-serif'
  ctx.fillText('HASIL SIMULASI PESERTA', pad, y)
  y += 32

  ctx.fillStyle = '#ffffff'
  ctx.font = `800 ${isStory ? 46 : 36}px Inter, system-ui, sans-serif`
  ctx.fillText(truncateText(ctx, userName, W - pad * 2), pad, y)
  y += isStory ? 60 : 46

  const subTitle = isSkd
    ? `${attempt.formasiNama || 'SKD Full'} · ${formatDateShort(attempt.finishedAt)} · ${formatDurationHuman(attempt.durationSec)}`
    : `Formasi: ${attempt.formasiNama || 'SKB'} · ${formatDateShort(attempt.finishedAt)}`
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '500 22px Inter, system-ui, sans-serif'
  ctx.fillText(truncateText(ctx, subTitle, W - pad * 2), pad, y)

  y += isStory ? 64 : 44

  // 4. Main Hero Score Card
  const heroH = isStory ? 350 : 230
  drawRoundedRect(ctx, pad, y, W - pad * 2, heroH, 32)
  const cardGrad = ctx.createLinearGradient(pad, y, W - pad, y + heroH)
  cardGrad.addColorStop(0, 'rgba(15, 23, 42, 0.96)')
  cardGrad.addColorStop(1, 'rgba(23, 32, 54, 0.92)')
  ctx.fillStyle = cardGrad
  ctx.fill()
  ctx.strokeStyle = isPositive
    ? 'rgba(52, 211, 153, 0.55)'
    : isWarn
      ? 'rgba(251, 191, 36, 0.5)'
      : 'rgba(129, 140, 248, 0.45)'
  ctx.lineWidth = 2.5
  ctx.stroke()

  // Status Badge
  const statusText = isSkd
    ? attempt.passed
      ? '✓  LULUS PASSING GRADE BKN'
      : 'BELUM MEMENUHI PASSING GRADE'
    : Number(attempt.skala100 || 0) >= 75
      ? '★  PERFORMA SKB SANGAT BAIK'
      : Number(attempt.skala100 || 0) >= 60
        ? 'PERFORMA SKB CUKUP SIAP'
        : 'SKB PERLU PENGUATAN'

  drawPill(ctx, statusText, W / 2, y + (isStory ? 38 : 24), {
    bg: isPositive
      ? 'rgba(16, 185, 129, 0.2)'
      : isWarn
        ? 'rgba(245, 158, 11, 0.2)'
        : 'rgba(244, 63, 94, 0.2)',
    border: isPositive
      ? 'rgba(52, 211, 153, 0.65)'
      : isWarn
        ? 'rgba(251, 191, 36, 0.65)'
        : 'rgba(251, 113, 133, 0.65)',
    fg: isPositive ? '#6ee7b7' : isWarn ? '#fde68a' : '#fda4af',
    font: '800 22px Inter, system-ui, sans-serif',
    padX: 28,
    height: 48,
    align: 'center',
  })

  // Big Score Number
  const mainNum = isSkd ? String(attempt.total ?? 0) : Number(attempt.skala100 || 0).toFixed(1)
  const mainDenom = isSkd ? `/ ${attempt.maxSkor || 550}` : '/ 100'

  ctx.save()
  ctx.font = `900 ${isStory ? 128 : 92}px Inter, system-ui, sans-serif`
  const numW = ctx.measureText(mainNum).width
  ctx.font = `700 ${isStory ? 44 : 34}px Inter, system-ui, sans-serif`
  const denW = ctx.measureText(` ${mainDenom}`).width
  const totalScoreW = numW + denW
  const startScoreX = (W - totalScoreW) / 2
  const scoreY = y + (isStory ? 122 : 84)

  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const numGrad = ctx.createLinearGradient(startScoreX, scoreY, startScoreX + numW, scoreY + 120)
  numGrad.addColorStop(0, '#ffffff')
  numGrad.addColorStop(1, isPositive ? '#6ee7b7' : '#7dd3fc')
  ctx.fillStyle = numGrad
  ctx.font = `900 ${isStory ? 128 : 92}px Inter, system-ui, sans-serif`
  ctx.fillText(mainNum, startScoreX, scoreY)

  ctx.fillStyle = '#94a3b8'
  ctx.font = `700 ${isStory ? 44 : 34}px Inter, system-ui, sans-serif`
  ctx.fillText(` ${mainDenom}`, startScoreX + numW, scoreY + (isStory ? 66 : 44))
  ctx.restore()

  // Bottom Meta Line inside Hero Card
  const metaParts = isSkd
    ? [
        `Skala 100: ${attempt.skala100}`,
        `Terjawab: ${attempt.answeredCount}/${attempt.totalSoal}`,
        ...(readinessStatus && readinessStatus !== 'Belum Ada Data' ? [`Status: ${readinessStatus}`] : []),
      ]
    : [
        `Skor Mentah: ${attempt.total}/${attempt.maxSkor}`,
        `Benar: ${attempt.correctCount}/${attempt.totalSoal}`,
      ]
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '600 22px Inter, system-ui, sans-serif'
  ctx.fillText(metaParts.join('   •   '), W / 2, y + heroH - (isStory ? 64 : 44))

  y += heroH + (isStory ? 46 : 28)

  // 5. Breakdown Section (SKD: TWK/TIU/TKP vs PG | SKB: Top Sub-Materi)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '700 20px Inter, system-ui, sans-serif'
  ctx.fillText(isSkd ? 'RINCIAN SUB-TES VS PASSING GRADE BKN' : 'PENGUASAAN MATERI TERBAIK', pad, y)
  y += isStory ? 42 : 34

  if (isSkd) {
    const rows = [
      {
        code: 'TWK',
        name: 'Tes Wawasan Kebangsaan',
        val: Number(attempt.scores?.TWK || 0),
        pg: SKD.bagian[0].passingGrade,
        max: SKD.bagian[0].maxSkor,
        c1: '#f59e0b',
        c2: '#fde047',
      },
      {
        code: 'TIU',
        name: 'Tes Intelegensia Umum',
        val: Number(attempt.scores?.TIU || 0),
        pg: SKD.bagian[1].passingGrade,
        max: SKD.bagian[1].maxSkor,
        c1: '#0ea5e9',
        c2: '#67e8f9',
      },
      {
        code: 'TKP',
        name: 'Tes Karakteristik Pribadi',
        val: Number(attempt.scores?.TKP || 0),
        pg: SKD.bagian[2].passingGrade,
        max: SKD.bagian[2].maxSkor,
        c1: '#8b5cf6',
        c2: '#e879f9',
      },
    ]

    const rowH = isStory ? 176 : 114
    const rowGap = isStory ? 24 : 14

    for (const r of rows) {
      const ok = r.val >= r.pg
      const diff = r.val - r.pg
      const pct = Math.min(1, r.val / r.max)
      const pgPct = r.pg / r.max

      drawRoundedRect(ctx, pad, y, W - pad * 2, rowH, 24)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)'
      ctx.fill()
      ctx.strokeStyle = ok ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 113, 133, 0.35)'
      ctx.lineWidth = 2
      ctx.stroke()

      const innerX = pad + 32
      const innerW = W - pad * 2 - 64

      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#ffffff'
      ctx.font = `800 ${isStory ? 30 : 24}px Inter, system-ui, sans-serif`
      ctx.fillText(r.code, innerX, y + (isStory ? 26 : 16))

      ctx.fillStyle = '#94a3b8'
      ctx.font = `500 ${isStory ? 22 : 19}px Inter, system-ui, sans-serif`
      ctx.fillText(`${r.name}  (PG ${r.pg})`, innerX + (isStory ? 92 : 76), y + (isStory ? 32 : 20))

      // Score & diff right
      const diffLabel = ok ? `Lulus (${diff >= 0 ? '+' : ''}${diff})` : `Kurang ${Math.abs(diff)}`
      drawPill(ctx, diffLabel, W - pad - 32, y + (isStory ? 22 : 14), {
        bg: ok ? 'rgba(16, 185, 129, 0.18)' : 'rgba(244, 63, 94, 0.18)',
        border: ok ? 'rgba(52, 211, 153, 0.5)' : 'rgba(251, 113, 133, 0.5)',
        fg: ok ? '#6ee7b7' : '#fda4af',
        font: '700 18px Inter, system-ui, sans-serif',
        padX: 16,
        height: 36,
        align: 'right',
      })

      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffffff'
      ctx.font = `800 ${isStory ? 32 : 26}px Inter, system-ui, sans-serif`
      ctx.fillText(`${r.val} / ${r.max}`, W - pad - 210, y + (isStory ? 25 : 16))

      // Progress Bar
      const barY = y + (isStory ? 98 : 68)
      const barH = isStory ? 22 : 16
      drawRoundedRect(ctx, innerX, barY, innerW, barH, barH / 2)
      ctx.fillStyle = '#070b14'
      ctx.fill()

      const fillW = Math.max(barH, innerW * pct)
      drawRoundedRect(ctx, innerX, barY, fillW, barH, barH / 2)
      const bGrad = ctx.createLinearGradient(innerX, barY, innerX + fillW, barY)
      bGrad.addColorStop(0, r.c1)
      bGrad.addColorStop(1, r.c2)
      ctx.fillStyle = bGrad
      ctx.fill()

      // PG Marker line
      const pgX = innerX + innerW * pgPct
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(pgX - 2, barY - 6, 4, barH + 12)

      if (isStory) {
        ctx.textAlign = 'left'
        ctx.fillStyle = '#64748b'
        ctx.font = '600 18px Inter, system-ui, sans-serif'
        ctx.fillText('0', innerX, barY + 34)
        ctx.textAlign = 'center'
        ctx.fillStyle = '#cbd5e1'
        ctx.fillText(`PG ${r.pg}`, pgX, barY + 34)
        ctx.textAlign = 'right'
        ctx.fillStyle = '#64748b'
        ctx.fillText(String(r.max), innerX + innerW, barY + 34)
      }

      y += rowH + rowGap
    }
  } else {
    // SKB top sub-materials
    const subs = Object.entries(attempt.perSub || {})
      .map(([name, st]) => ({
        name,
        pct: st.max > 0 ? Math.round((st.skor / st.max) * 100) : 0,
        skor: st.skor || 0,
        max: st.max || 0,
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, isStory ? 5 : 3)

    const rowH = isStory ? 112 : 108
    const rowGap = isStory ? 18 : 14

    for (const s of subs) {
      drawRoundedRect(ctx, pad, y, W - pad * 2, rowH, 22)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(51, 70, 109, 0.85)'
      ctx.lineWidth = 2
      ctx.stroke()

      const innerX = pad + 28
      const innerW = W - pad * 2 - 56

      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#f8fafc'
      ctx.font = '700 22px Inter, system-ui, sans-serif'
      ctx.fillText(truncateText(ctx, s.name, innerW - 140), innerX, y + 20)

      ctx.textAlign = 'right'
      ctx.fillStyle = s.pct >= 75 ? '#6ee7b7' : s.pct >= 55 ? '#7dd3fc' : '#fde68a'
      ctx.font = '800 24px Inter, system-ui, sans-serif'
      ctx.fillText(`${s.pct}%`, innerX + innerW, y + 19)

      const barY = y + 66
      const barH = 16
      drawRoundedRect(ctx, innerX, barY, innerW, barH, 8)
      ctx.fillStyle = '#070b14'
      ctx.fill()

      const fillW = Math.max(16, innerW * (s.pct / 100))
      drawRoundedRect(ctx, innerX, barY, fillW, barH, 8)
      const bGrad = ctx.createLinearGradient(innerX, barY, innerX + fillW, barY)
      bGrad.addColorStop(0, '#10b981')
      bGrad.addColorStop(1, '#38bdf8')
      ctx.fillStyle = bGrad
      ctx.fill()

      y += rowH + rowGap
    }
  }

  // 6. Marketing Footer Banner (Anchored near bottom)
  const footerH = isStory ? 240 : 156
  const footerY = H - pad - footerH

  drawRoundedRect(ctx, pad, footerY, W - pad * 2, footerH, 28)
  const fGrad = ctx.createLinearGradient(pad, footerY, W - pad, footerY + footerH)
  fGrad.addColorStop(0, 'rgba(99, 102, 241, 0.22)')
  fGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.95)')
  fGrad.addColorStop(1, 'rgba(16, 185, 129, 0.2)')
  ctx.fillStyle = fGrad
  ctx.fill()
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
  ctx.lineWidth = 2
  ctx.stroke()

  const hostUrl = typeof window !== 'undefined' && window.location?.host
    ? window.location.host
    : 'siapcat.my.id'

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#cbd5e1'
  ctx.font = `600 ${isStory ? 24 : 20}px Inter, system-ui, sans-serif`
  ctx.fillText('Sudah Siap CPNS atau Belum? Cek Skor & Statusmu Gratis di:', W / 2, footerY + (isStory ? 38 : 24))

  ctx.fillStyle = '#38bdf8'
  ctx.font = `800 ${isStory ? 30 : 25}px Inter, system-ui, sans-serif`
  ctx.fillText(truncateText(ctx, hostUrl, W - pad * 2 - 48), W / 2, footerY + (isStory ? 92 : 62))

  ctx.fillStyle = '#94a3b8'
  ctx.font = `600 ${isStory ? 20 : 17}px Inter, system-ui, sans-serif`
  ctx.fillText('Simulasi CAT Standar BKN  ·  SKD 110 Soal  ·  100 Formasi SKB Populer', W / 2, footerY + (isStory ? 160 : 108))

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  const safeSlug = String(attempt.type || 'SKD').toLowerCase()
  const filename = `kartu-skor-${safeSlug}-${format}-${attempt.total}.png`

  return { dataUrl, blob, filename }
}
