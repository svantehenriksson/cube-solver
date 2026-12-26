// Colours and canvas drawing for Algorithm Labs stickers.

export const UNAFFECTED_COLOR = '#d6d8de'
export const TEXTURE_SIZE = 256

// Soft pastels with hues spaced evenly around the colour wheel, so every pair stays distinguishable.
export function pastelColors(ids) {
  return Object.fromEntries(
    ids.map((id, i) => [id, `hsl(${Math.round(210 + (i * 360) / ids.length) % 360}, 62%, ${i % 2 ? 84 : 78}%)`]),
  )
}

// Pattern follows the face the sticker originally faced: U/D solid, L/R stripes, F/B dots.
export const PATTERN_BY_FACE = { U: 'solid', D: 'solid', L: 'stripes', R: 'stripes', F: 'dots', B: 'dots' }

const PATTERN_INK = 'rgba(30, 30, 50, 0.13)'
const LABEL_INK = '#1f2230'

function drawStripes(ctx, size) {
  ctx.strokeStyle = PATTERN_INK
  ctx.lineWidth = 5
  ctx.beginPath()
  for (let offset = -size; offset < size; offset += 20) {
    ctx.moveTo(offset, size)
    ctx.lineTo(offset + size, 0)
  }
  ctx.stroke()
}

function drawDots(ctx, size) {
  ctx.fillStyle = PATTERN_INK
  const spacing = 24
  for (let row = 0; row * spacing < size + spacing; row++) {
    // Offset every other row for an even, staggered dot grid.
    const shift = row % 2 ? spacing / 2 : 0
    for (let x = shift; x < size + spacing; x += spacing) {
      ctx.beginPath()
      ctx.arc(x, row * spacing, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawLabel(ctx, size, label, color) {
  ctx.font = '600 54px system-ui, "Segoe UI", Roboto, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const width = Math.min(size - 16, ctx.measureText(label).width + 28)
  const height = 74
  // An untextured patch in the sticker's own colour keeps the label readable on top of patterns.
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect((size - width) / 2, (size - height) / 2, width, height, 14)
  ctx.fill()
  ctx.fillStyle = LABEL_INK
  ctx.fillText(label, size / 2, size / 2 + 2)
}

export function drawSticker(ctx, { color, pattern, label }) {
  const size = ctx.canvas.width
  ctx.fillStyle = color
  ctx.fillRect(0, 0, size, size)
  if (pattern === 'stripes') drawStripes(ctx, size)
  if (pattern === 'dots') drawDots(ctx, size)
  if (label) drawLabel(ctx, size, label, color)
}
