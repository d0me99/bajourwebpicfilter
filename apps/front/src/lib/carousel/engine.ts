// @ts-nocheck
// Raster engine of the carousel generator: the Basler Rasterfilm (after Wolfgang
// Weingart) and the other looks, plus canvas text and logo helpers. Ported unchanged
// from the design prototype, where every look was tuned by eye; per-pixel code on
// typed arrays does not survive `noUncheckedIndexedAccess` without obscuring it, so
// this one file opts out of type checking. Presentation only: no data, no rules.
var LOOKS = [
  { id: 'duotone', name: 'Duotone-Punkte', desc: 'Punkte in Farbe 1 auf Papier. Stark wiedererkennbar.' },
  {
    id: 'verlauf',
    name: 'Farbverlauf + Raster',
    desc: 'Schatten in Farbe 1, Mitteltöne in Farbe 2, Lichter in Papier, dazu ein feines Raster.'
  },
  {
    id: 'druck',
    name: 'Feines Druckraster',
    desc: 'Das Foto bleibt farbig, ein feines Punktmuster in Farbe 1 liegt darüber.'
  },
  {
    id: 'farbraster',
    name: 'Farb-Punktraster',
    desc: 'Punkte in den Farben des Fotos auf Papier. Grafischer als das Druckraster.'
  },
  {
    id: 'riso',
    name: 'Riso zweifarbig',
    desc: 'Farbe 1 und Farbe 2 als Druckfarben, leicht versetzt, wie Risographie.'
  },
  { id: 'linien', name: 'Linienraster', desc: 'Waagrechte Linien in den Farben des Fotos auf Papier.' },
  {
    id: 'schraffur',
    name: 'Schraffur',
    desc: 'Diagonale Linien in Farbe 1, in dunklen Stellen gekreuzt mit Farbe 2.'
  },
  {
    id: 'farbblock',
    name: 'Farbblock',
    desc: 'Eine schräge Fläche in Farbe 2 schneidet ins Bild, darin läuft das Raster weiter.',
    comp: true
  },
  {
    id: 'verlaufraster',
    name: 'Raster-Verlauf',
    desc: 'Punkte in Farbe 2 wachsen aus einer Ecke ins Bild, bis sie zur vollen Fläche werden.',
    comp: true
  },
  {
    id: 'fokus',
    name: 'Fokus-Kreis',
    desc: 'Ein Kreis zeigt das Motiv in Originalfarbe, rundherum Raster. Fokus per Klick setzen.',
    comp: true
  },
  {
    id: 'doppeldruck',
    name: 'Doppeldruck',
    desc: 'Zwei flächige Druckfarben, deutlich gegeneinander verschoben. Plakativ.',
    comp: true
  },
  {
    id: 'ausfransen',
    name: 'Ausgefranst',
    desc: 'Das Foto bleibt farbig und löst sich zum Rand hin in Papier-Punkte auf.',
    comp: true
  },
  {
    id: 'streifen',
    name: 'Streifen',
    desc: 'Waagrechte Bänder wechseln zwischen Original und Raster.',
    comp: true
  },
  {
    id: 'weingart',
    name: 'Basler Rasterfilm',
    desc: 'Nach Wolfgang Weingart: feines Raster in Farbe 1, dazu ein Fenster mit grobem Rasterfilm in Farbe 2. Als Lupe zeigt es das erkannte Gesicht oder Motiv vergrössert. Moiré ist gewollt.',
    hist: true
  },
  {
    id: 'holzstich',
    name: 'Holzstich',
    desc: 'Linien wie in den illustrierten Zeitungen des 19. Jahrhunderts: Sie biegen sich mit den Formen und werden in den Schatten dicker.',
    hist: true
  },
  {
    id: 'mezzotinto',
    name: 'Mezzotinto-Korn',
    desc: 'Unregelmässiges, samtiges Korn in Farbe 1 statt geordneter Punkte. Ruhig und fein.',
    hist: true
  },
  {
    id: 'stahlstich',
    name: 'Stahlstich',
    desc: 'Gewellte Feinlinien wie auf Banknoten und Wertpapieren, in den Schatten gekreuzt mit Farbe 2.',
    hist: true
  },
  {
    id: 'spritz',
    name: 'Litho-Spritztechnik',
    desc: 'Gesprenkelte Farbe wie auf alten Plakaten: Farbe 2 in den Mitteltönen, Farbe 1 in den Schatten.',
    hist: true
  },
  {
    id: 'photochrom',
    name: 'Photochrom',
    desc: 'Weich nachkoloriert wie die Zürcher Postkarten um 1900: Tonwerte in den Palettenfarben, dazu gedämpfte Originalfarben.',
    hist: true
  },
  {
    id: 'cyano',
    name: 'Cyanotypie',
    desc: 'Blaupause in Berliner Blau mit gepinseltem Rand. Nutzt nur die Papierfarbe.',
    hist: true
  },
  {
    id: 'kopie',
    name: 'Fotokopie',
    desc: 'Harter Kontrast, Tonerstaub, Kopierstreifen und dunkle Ränder wie in einem Fanzine.',
    hist: true
  },
  {
    id: 'fax',
    name: 'Bildtelegrafie',
    desc: 'Pressefoto per Leitung: Bildzeilen in Farbe 1, einzelne Zeilen verrutscht.',
    hist: true
  },
  {
    id: 'dither',
    name: 'Einbit-Dithering',
    desc: 'Pixelmuster wie auf den ersten Macs, nur Farbe 1 und Papier.',
    hist: true
  },
  {
    id: 'teletext',
    name: 'Teletext',
    desc: 'Grobe Blockgrafik in drei Farben, mit Fugen wie beim Videotext.',
    hist: true
  }
]
var COMBOS = [
  { name: 'Aubergine · Pink · Pfirsich', c: ['#770A6A', '#FF0D63', '#FDDDD2'] },
  { name: 'Schwarz · Pink · Weiss', c: ['#1A1A1A', '#FF0D63', '#FFFFFF'] },
  { name: 'Pink · Aubergine · Weiss', c: ['#FF0D63', '#770A6A', '#FFFFFF'] },
  { name: 'Nachtblau · Pink · Creme', c: ['#1B2A4A', '#FF0D63', '#FBF4EA'] },
  { name: 'Petrol · Orange · Creme', c: ['#0E4B50', '#FF7A3D', '#FBF4EA'] },
  { name: 'Waldgrün · Pink · Hellgrau', c: ['#1F3B2D', '#FF0D63', '#EEEEEA'] },
  { name: 'Ultramarin · Rot · Weiss', c: ['#2433B5', '#F23A2E', '#FFFFFF'] },
  { name: 'Graphit · Senf · Papier', c: ['#2E2E2E', '#E0A526', '#F6F1E7'] }
]
function hexRgb(h) {
  var n = parseInt(String(h).replace('#', ''), 16)
  if (isNaN(n)) n = 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

// Coverage (0..1) of a dot screen at angle (c = cos, sn = sin), cell size s, darkness d.
function dotCov(x, y, c, sn, s, d) {
  var u = (x * c + y * sn) / s,
    v = (y * c - x * sn) / s
  u = u - Math.floor(u) - 0.5
  v = v - Math.floor(v) - 0.5
  var dist = Math.sqrt(u * u + v * v) * s
  var rad = s * 0.7071 * Math.sqrt(d)
  return clamp01(rad - dist + 0.5) * Math.min(1, rad * 2)
}
// Coverage of a line screen.
function lineCov(x, y, c, sn, s, d) {
  var v = (y * c - x * sn) / s
  v = Math.abs(v - Math.floor(v) - 0.5) * s
  var half = d * s * 0.5
  return clamp01(half - v + 0.5) * Math.min(1, half * 2)
}

// Stable pseudo-random value 0..1 for an integer grid point.
function hash2(x, y, seed) {
  var n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967296
}
// Smooth value noise with grid size g.
function vnoise(x, y, g, seed) {
  var gx = x / g,
    gy = y / g,
    ix = Math.floor(gx),
    iy = Math.floor(gy),
    fx = gx - ix,
    fy = gy - iy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  var a = hash2(ix, iy, seed),
    b = hash2(ix + 1, iy, seed),
    c = hash2(ix, iy + 1, seed),
    d = hash2(ix + 1, iy + 1, seed)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
// Separable box blur of a single-channel float image.
function boxBlur(src, w, h, r) {
  var tmp = new Float32Array(w * h),
    out = new Float32Array(w * h),
    x,
    y,
    acc,
    n
  for (y = 0; y < h; y++) {
    var row = y * w
    acc = 0
    n = 0
    for (x = -r; x < w; x++) {
      if (x + r < w) {
        acc += src[row + x + r]
        n++
      }
      if (x - r - 1 >= 0) {
        acc -= src[row + x - r - 1]
        n--
      }
      if (x >= 0) tmp[row + x] = acc / n
    }
  }
  for (x = 0; x < w; x++) {
    acc = 0
    n = 0
    for (y = -r; y < h; y++) {
      if (y + r < h) {
        acc += tmp[(y + r) * w + x]
        n++
      }
      if (y - r - 1 >= 0) {
        acc -= tmp[(y - r - 1) * w + x]
        n--
      }
      if (y >= 0) out[y * w + x] = acc / n
    }
  }
  return out
}

// Local search for striking details (no AI): edge density plus saturation, scored per window.
// Returns up to two non-overlapping regions as fractions of the image.
function findSalient(img, w, h) {
  var sw = 96,
    sh = Math.max(8, Math.round((h * sw) / w)),
    d = img.data,
    lum = new Float32Array(sw * sh),
    sal = new Float32Array(sw * sh)
  for (var y = 0; y < sh; y++)
    for (var x = 0; x < sw; x++) {
      var i =
        (Math.min(h - 1, Math.floor(((y + 0.5) * h) / sh)) * w +
          Math.min(w - 1, Math.floor(((x + 0.5) * w) / sw))) *
        4
      var mx = Math.max(d[i], d[i + 1], d[i + 2]),
        mn = Math.min(d[i], d[i + 1], d[i + 2])
      lum[y * sw + x] = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255
      sal[y * sw + x] = mx > 0 ? ((mx - mn) / mx) * 0.35 : 0
    }
  for (y = 1; y < sh - 1; y++)
    for (x = 1; x < sw - 1; x++) {
      var gx = lum[y * sw + x + 1] - lum[y * sw + x - 1],
        gy = lum[(y + 1) * sw + x] - lum[(y - 1) * sw + x]
      sal[y * sw + x] += Math.min(1, Math.sqrt(gx * gx + gy * gy) * 3)
    }
  var I = new Float32Array((sw + 1) * (sh + 1))
  for (y = 0; y < sh; y++)
    for (x = 0; x < sw; x++)
      I[(y + 1) * (sw + 1) + x + 1] =
        sal[y * sw + x] + I[y * (sw + 1) + x + 1] + I[(y + 1) * (sw + 1) + x] - I[y * (sw + 1) + x]
  var cands = [],
    sizes = [0.22, 0.32]
  for (var si = 0; si < sizes.length; si++) {
    var ww = Math.round(Math.min(sw, sh) * sizes[si] * 1.4),
      hh = Math.round(Math.min(sw, sh) * sizes[si])
    for (y = 0; y + hh <= sh; y += 2)
      for (x = 0; x + ww <= sw; x += 2) {
        var sum =
          I[(y + hh) * (sw + 1) + x + ww] -
          I[y * (sw + 1) + x + ww] -
          I[(y + hh) * (sw + 1) + x] +
          I[y * (sw + 1) + x]
        var cx = (x + ww / 2) / sw - 0.5,
          cy = (y + hh / 2) / sh - 0.5
        cands.push({
          s: (sum / (ww * hh)) * (1 - 0.5 * (cx * cx + cy * cy)),
          x: x / sw,
          y: y / sh,
          w: ww / sw,
          h: hh / sh
        })
      }
  }
  cands.sort(function (a, b) {
    return b.s - a.s
  })
  var out = []
  for (var k = 0; k < cands.length && out.length < 2; k++) {
    var c = cands[k],
      ok = true
    for (var j = 0; j < out.length; j++) {
      var o = out[j],
        ix = Math.max(0, Math.min(c.x + c.w, o.x + o.w) - Math.max(c.x, o.x)),
        iy = Math.max(0, Math.min(c.y + c.h, o.y + o.h) - Math.max(c.y, o.y))
      if (ix * iy > 0.05 * c.w * c.h) ok = false
    }
    if (ok)
      out.push({ kind: 'motiv', label: 'Ausschnitt ' + (out.length + 1), x: c.x, y: c.y, w: c.w, h: c.h })
  }
  return out
}

// Validate regions Claude returned: fractions 0..1, faces first, at most six.
function cleanRegions(raw) {
  var list = raw && Array.isArray(raw.regions) ? raw.regions : Array.isArray(raw) ? raw : []
  var out = []
  for (var i = 0; i < list.length && out.length < 6; i++) {
    var r = list[i] || {},
      x = clamp01(Number(r.x)),
      y = clamp01(Number(r.y))
    var w = Math.min(1 - x, clamp01(Number(r.w))),
      h = Math.min(1 - y, clamp01(Number(r.h)))
    if (!(w > 0.01 && h > 0.01)) continue
    out.push({
      kind: r.kind === 'gesicht' ? 'gesicht' : 'motiv',
      label: String(r.label || '').slice(0, 40),
      x: x,
      y: y,
      w: w,
      h: h
    })
  }
  out.sort(function (a, b) {
    return (a.kind === 'gesicht' ? 0 : 1) - (b.kind === 'gesicht' ? 0 : 1)
  })
  return out
}

// Overlay for checking: optional 12 x 8 layout grid, then the detected regions with labels.
function drawRegions(ctx, regs, w, h, grid) {
  var lw = Math.max(2, Math.round(Math.min(w, h) * 0.006))
  ctx.save()
  if (grid) {
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.setLineDash([])
    ctx.beginPath()
    for (var gx = 1; gx < 12; gx++) {
      ctx.moveTo(Math.round((gx * w) / 12) + 0.5, 0)
      ctx.lineTo(Math.round((gx * w) / 12) + 0.5, h)
    }
    for (var gy = 1; gy < 8; gy++) {
      ctx.moveTo(0, Math.round((gy * h) / 8) + 0.5)
      ctx.lineTo(w, Math.round((gy * h) / 8) + 0.5)
    }
    ctx.stroke()
  }
  ctx.font = '700 ' + Math.max(11, Math.round(Math.min(w, h) * 0.045)) + 'px Roboto, sans-serif'
  ctx.textBaseline = 'bottom'
  for (var i = 0; i < regs.length; i++) {
    var r = regs[i],
      col = r.kind === 'gesicht' ? '#FF0D63' : '#FFFFFF'
    ctx.lineWidth = lw
    ctx.strokeStyle = '#1a1a1a'
    ctx.setLineDash([])
    ctx.strokeRect(r.x * w, r.y * h, r.w * w, r.h * h)
    ctx.strokeStyle = col
    ctx.setLineDash([lw * 3, lw * 2])
    ctx.strokeRect(r.x * w, r.y * h, r.w * w, r.h * h)
    var tx = r.x * w + lw,
      ty = Math.max(lw * 6, r.y * h - lw)
    ctx.lineWidth = lw * 1.5
    ctx.strokeStyle = '#1a1a1a'
    ctx.setLineDash([])
    ctx.strokeText(r.label, tx, ty)
    ctx.fillStyle = col
    ctx.fillText(r.label, tx, ty)
  }
  ctx.restore()
}

// "Ohne Farbe": render the look in neutral inks and use it only as a pattern over the colour photo.
function renderLookPal(id, src, blur, w, h, s, strength, pal, focus, vary, ex) {
  if (!pal.none) return renderLook(id, src, blur, w, h, s, strength, pal, focus, vary, ex)
  var mask = renderLook(
    id,
    src,
    blur,
    w,
    h,
    s,
    1,
    { i1: [0, 0, 0], i2: [120, 120, 120], pa: [255, 255, 255] },
    focus,
    vary,
    ex
  )
  var md = mask.data,
    a = src.data,
    out = new ImageData(w, h),
    o = out.data
  for (var i = 0; i < md.length; i += 4) {
    var m = (0.2126 * md[i] + 0.7152 * md[i + 1] + 0.0722 * md[i + 2]) / 255
    for (var c = 0; c < 3; c++) {
      var v = a[i + c],
        light = v + (255 - v) * 0.12,
        dk = v * 0.22
      var res = dk + (light - dk) * m
      o[i + c] = v + (res - v) * strength
    }
    o[i + 3] = 255
  }
  return out
}

// The Rasterfilm structure (fine screen, coarse film window, moiré) printed with the photo's own
// colours instead of the palette (ex.real, used in the «weingart» branch of renderLook): the fine
// screen prints a deep tone of the pixel's colour, the coarse film a vivid one of the picture it
// shows (in a magnifier window: the enlarged spot), the paper a pale tint. Other looks fall back
// to renderLookPal without a palette.
function renderLookReal(id, src, blur, w, h, s, focus, vary, ex) {
  if (id !== 'weingart') return renderLookPal(id, src, blur, w, h, s, 1, { none: true }, focus, vary, ex)
  var x2 = {}
  for (var k in ex || {}) x2[k] = ex[k]
  x2.real = true
  var res = renderLook(
    id,
    src,
    blur,
    w,
    h,
    s,
    1,
    { i1: [0, 0, 0], i2: [0, 0, 0], pa: [255, 255, 255] },
    focus,
    vary,
    x2
  )
  if (ex) ex.winOut = x2.winOut
  return res
}
// Real-colour inks for ex.real, written into reused arrays (no allocation per pixel).
function realInks(a, ia, ib, J1, J2, JP) {
  var La = 0.2126 * a[ia] + 0.7152 * a[ia + 1] + 0.0722 * a[ia + 2],
    Lb = 0.2126 * a[ib] + 0.7152 * a[ib + 1] + 0.0722 * a[ib + 2]
  for (var c = 0; c < 3; c++) {
    var v = a[ia + c],
      u = a[ib + c]
    J1[c] = Math.max(0, Math.min(255, (La + (v - La) * 1.6) * 0.55))
    J2[c] = Math.max(0, Math.min(255, (Lb + (u - Lb) * 1.6) * 0.95))
    JP[c] = v + (255 - v) * 0.62
  }
}

// The slide editor can place the coarse window by hand (ex.win, 0 … 1 of the layer) and turn
// it unrastered (ex.winClear): then the engine draws no window at all and the caller paints the
// photo itself there. ex.winOut reports where the windows ended up, for the editor's frame.
function applyWin(WIN, ex, w, h) {
  if (!ex) return WIN
  var W0 = WIN[0]
  if (ex.win && W0 && WIN.length === 1) {
    var nx0 = Math.max(0, ex.win.x) * w,
      ny0 = Math.max(0, ex.win.y) * h
    var nx1 = Math.min(1, ex.win.x + ex.win.w) * w,
      ny1 = Math.min(1, ex.win.y + ex.win.h) * h
    if (W0.z > 1.2) {
      // Magnifier: keep the enlarged spot and the zoom, move and size the frame.
      var scx = W0.sx0 + (W0.x1 - W0.x0) / (2 * W0.z),
        scy = W0.sy0 + (W0.y1 - W0.y0) / (2 * W0.z)
      W0.sx0 = scx - (nx1 - nx0) / (2 * W0.z)
      W0.sy0 = scy - (ny1 - ny0) / (2 * W0.z)
    } else {
      W0.sx0 = nx0
      W0.sy0 = ny0
    }
    W0.x0 = nx0
    W0.y0 = ny0
    W0.x1 = Math.max(nx0 + 2, nx1)
    W0.y1 = Math.max(ny0 + 2, ny1)
  }
  ex.winOut = WIN.map(function (q) {
    return { x: q.x0 / w, y: q.y0 / h, w: (q.x1 - q.x0) / w, h: (q.y1 - q.y0) / h }
  })
  return ex.winClear ? [] : WIN
}

function renderLook(id, src, blur, w, h, s, strength, pal, focus, vary, ex) {
  // Per-image variation: a seed picks angles, cell size, positions and noise, so no two pictures look identical.
  var vOn = vary != null,
    nsd = vOn ? (vary | 0) * 101 : 0
  var rv = function (k) {
    return vOn ? hash2(vary | 0, k, 977) : 0.5
  }
  var dA = vOn ? (rv(1) - 0.5) * 0.8 : 0
  if (vOn) s *= 0.82 + rv(2) * 0.36
  var I1 = pal.i1,
    I2 = pal.i2,
    PA = pal.pa
  var fx = (focus && focus.x != null ? focus.x : 0.5) * w,
    fy = (focus && focus.y != null ? focus.y : 0.45) * h
  var minWH = Math.min(w, h),
    R = minWH * 0.36,
    ringW = Math.max(2, minWH * 0.012)
  // Farbblock edge: line from (0.56w, h) to (0.78w, 0); unit normal for signed pixel distance.
  var bx0 = (vOn ? 0.6 + rv(4) * 0.16 : 0.7) * w,
    bx1 = bx0 + (vOn ? 0.06 + rv(5) * 0.2 : 0.16) * w,
    bdx = bx1 - bx0,
    bdy = -h,
    blen = Math.sqrt(bdx * bdx + bdy * bdy)
  var bnx = -bdy / blen,
    bny = bdx / blen
  var bflip = vOn && (fx > 0.55 * w ? true : fx < 0.45 * w ? false : rv(3) < 0.5),
    gflipX = vOn && rv(6) < 0.5,
    gflipY = vOn && rv(7) < 0.3
  var off = Math.max(3, Math.round(minWH * 0.018)),
    band = Math.max(8, Math.round(minWH / (vOn ? 5 + rv(8) * 5 : 7)))
  var svert = vOn && rv(9) < 0.4,
    sphase = vOn && rv(10) < 0.5 ? 0 : 1
  var DIRS = { diag: 0.7854, h: 0, v: 1.5708, diag2: 2.3562 }
  var oth = ex && DIRS[ex.dir] != null ? DIRS[ex.dir] : vOn ? rv(11) * 6.2832 : 0.7854,
    offMag = ex && ex.offset != null ? (minWH * ex.offset) / 100 : off * 1.414
  // Doppeldruck: the second plate is shifted by offMag pixels (ex.offset = percent of the short side).
  var odx = Math.round(offMag * Math.cos(oth)),
    ody = Math.round(offMag * Math.sin(oth))
  var edge = minWH * 0.2,
    bigS = s * 2.2
  // Auto levels: stretch luminance between the 1st and 99th percentile so dark photos don't clog.
  var hist = new Uint32Array(256),
    cnt = 0,
    bd = blur.data
  for (var q = 0; q < bd.length; q += 16) {
    hist[Math.round(0.2126 * bd[q] + 0.7152 * bd[q + 1] + 0.0722 * bd[q + 2])]++
    cnt++
  }
  var acc = 0,
    lo = 0,
    hi = 255
  for (q = 0; q < 256; q++) {
    acc += hist[q]
    if (acc >= cnt * 0.01) {
      lo = q
      break
    }
  }
  acc = 0
  for (q = 255; q >= 0; q--) {
    acc += hist[q]
    if (acc >= cnt * 0.01) {
      hi = q
      break
    }
  }
  if (hi - lo < 40) {
    lo = Math.max(0, lo - 20)
    hi = Math.min(255, hi + 20)
  }
  var lvA = 255 / (hi - lo),
    lvB = lo / 255
  // Brightness: shifts every level-corrected tone (ex.bright, -0.5 .. 0.5).
  if (ex && ex.bright) lvB -= ex.bright / lvA
  var out = new ImageData(w, h),
    o = out.data,
    a = src.data,
    b = blur.data,
    RJ1 = [0, 0, 0],
    RJ2 = [0, 0, 0],
    RJP = [0, 0, 0]
  // Sharp, level-corrected luminance per pixel, plus a wide blur of it, for the looks that need them.
  var L = null,
    LB = null,
    DG = null,
    dpx = 1,
    gw = 1
  if (
    id === 'holzstich' ||
    id === 'weingart' ||
    id === 'kopie' ||
    id === 'dither' ||
    id === 'cyano' ||
    id === 'photochrom'
  ) {
    L = new Float32Array(w * h)
    for (var p0 = 0; p0 < w * h; p0++) {
      var i0 = p0 * 4
      L[p0] = clamp01(((0.2126 * a[i0] + 0.7152 * a[i0 + 1] + 0.0722 * a[i0 + 2]) / 255 - lvB) * lvA)
    }
  }
  if (id === 'holzstich') LB = boxBlur(L, w, h, Math.max(2, Math.round(s * 3)))
  if (id === 'weingart') LB = boxBlur(L, w, h, Math.max(2, Math.round(s * 2.2)))
  if (id === 'dither') {
    // Atkinson dithering on a grid of dpx-sized pixels.
    dpx = Math.max(1, Math.round(s * 0.5))
    var Ld = dpx > 1 ? boxBlur(L, w, h, dpx >> 1) : L
    gw = Math.ceil(w / dpx)
    var gh = Math.ceil(h / dpx),
      E = new Float32Array(gw * gh)
    DG = new Uint8Array(gw * gh)
    for (var gy = 0; gy < gh; gy++)
      for (var gx = 0; gx < gw; gx++) {
        var sy0 = Math.min(h - 1, gy * dpx + (dpx >> 1)),
          sx0 = Math.min(w - 1, gx * dpx + (dpx >> 1))
        E[gy * gw + gx] = clamp01((Ld[sy0 * w + sx0] - 0.5) * 1.15 + 0.5)
      }
    var nb = [
      [1, 0],
      [2, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
      [0, 2]
    ]
    for (gy = 0; gy < gh; gy++)
      for (gx = 0; gx < gw; gx++) {
        var k0 = gy * gw + gx,
          ov = E[k0],
          nv = ov < 0.5 ? 0 : 1,
          er = (ov - nv) / 8
        DG[k0] = nv ? 0 : 1
        for (var q2 = 0; q2 < 6; q2++) {
          var nx = gx + nb[q2][0],
            ny = gy + nb[q2][1]
          if (nx >= 0 && nx < gw && ny < gh) E[ny * gw + nx] += er
        }
      }
  }
  var c30 = Math.cos(0.5236 + dA),
    s30 = Math.sin(0.5236 + dA),
    cm40 = Math.cos(-0.6981 + dA),
    sm40 = Math.sin(-0.6981 + dA),
    c7 = Math.cos(0.1222 + dA),
    s7 = Math.sin(0.1222 + dA)
  var CY = [20, 56, 118]
  // Weingart collage: a rectangle where the coarse film shows a displaced part of the picture.
  // The collage rectangle sits on the side away from the focus point, so it doesn't cover the subject.
  var wx0 = (vOn ? (fx < 0.5 * w ? 0.5 + rv(13) * 0.08 : 0.02 + rv(13) * 0.08) : 0.5) * w,
    wx1 = wx0 + (vOn ? 0.36 + rv(14) * 0.1 : 0.44) * w
  var wy0 = (vOn ? 0.04 + rv(15) * 0.3 : 0.08) * h,
    wy1 = wy0 + (vOn ? 0.45 + rv(16) * 0.2 : 0.62) * h
  var wsx = Math.round((vOn ? (rv(17) - 0.5) * 0.5 : -0.22) * w),
    wsy = Math.round((vOn ? (rv(18) - 0.5) * 0.3 : 0.08) * h)
  var wbandY0 = (vOn ? 0.1 + rv(19) * 0.75 : 0.78) * h,
    wbandY1 = wbandY0 + 0.08 * h,
    coarse = s * (ex && ex.coarse ? ex.coarse : vOn ? 3.5 + rv(20) * 2.5 : 4.5)
  var wp1 = vOn ? 6 + rv(21) * 7 : 9,
    wp2 = vOn ? 15 + rv(22) * 16 : 23
  // Basler Rasterfilm windows: each maps a destination rectangle to a source rectangle (z = magnification).
  // Modes: 'lupe' enlarges the first region, 'ort' puts the coarse film over the regions in place,
  // 'collage' (or no regions) shows a displaced part of the picture. Rectangles snap to a 12 x 8 layout grid.
  var WIN = [],
    MARK = null,
    markW = Math.max(1.5, minWH * 0.006)
  if (id === 'weingart') {
    var wMode = ex && ex.mode ? ex.mode : 'lupe',
      regs = ex && ex.regions ? ex.regions : []
    var gcx = w / 12,
      gcy = h / 8
    var snapX = function (v) {
        return Math.round(v / gcx) * gcx
      },
      snapY = function (v) {
        return Math.round(v / gcy) * gcy
      }
    if (regs.length && wMode === 'ort') {
      for (var rq = 0; rq < Math.min(3, regs.length); rq++) {
        var rg = regs[rq]
        var ox0 = snapX((rg.x - rg.w * 0.12) * w),
          oy0 = snapY((rg.y - rg.h * 0.12) * h)
        var ox1 = Math.max(ox0 + gcx, snapX((rg.x + rg.w * 1.12) * w)),
          oy1 = Math.max(oy0 + gcy, snapY((rg.y + rg.h * 1.12) * h))
        WIN.push({
          x0: ox0,
          y0: oy0,
          x1: ox1,
          y1: oy1,
          sx0: ox0,
          sy0: oy0,
          z: 1,
          fine: rg.kind === 'gesicht'
        })
      }
    } else if (regs.length && wMode === 'lupe') {
      var rg0 = regs[0],
        zz = ex && ex.zoom ? ex.zoom : vOn ? 1.8 + rv(23) * 0.9 : 2.2
      var rcx = (rg0.x + rg0.w / 2) * w,
        rcy = (rg0.y + rg0.h / 2) * h
      var dW = Math.max(gcx * 3, Math.min(gcx * 6, Math.round((rg0.w * w * zz) / gcx) * gcx))
      var zE = dW / Math.max(1, rg0.w * w)
      var dH = Math.max(gcy * 3, Math.min(gcy * 7, Math.round((rg0.h * h * zE) / gcy) * gcy))
      // Try every grid position and keep the one that covers the fewest regions, then stays close to the detail.
      var lx0 = 0,
        ly0 = 0,
        best = Infinity
      for (var cx0 = 0; cx0 + dW <= w + 1; cx0 += gcx)
        for (var cy0 = 0; cy0 + dH <= h + 1; cy0 += gcy) {
          var cost = 0
          for (var rr = 0; rr < regs.length; rr++) {
            var R0 = regs[rr],
              ax0 = (R0.x - R0.w * 0.1) * w,
              ay0 = (R0.y - R0.h * 0.1) * h,
              ax1 = (R0.x + R0.w * 1.1) * w,
              ay1 = (R0.y + R0.h * 1.1) * h
            var ovx = Math.max(0, Math.min(ax1, cx0 + dW) - Math.max(ax0, cx0)),
              ovy = Math.max(0, Math.min(ay1, cy0 + dH) - Math.max(ay0, cy0))
            cost += ((ovx * ovy) / Math.max(1, (ax1 - ax0) * (ay1 - ay0))) * 100
          }
          var ddx = (cx0 + dW / 2 - rcx) / w,
            ddy = (cy0 + dH / 2 - rcy) / h
          cost +=
            Math.sqrt(ddx * ddx + ddy * ddy) * 3 + (vOn ? hash2(cx0 | 0, cy0 | 0, (vary | 0) + 5) * 1.5 : 0)
          if (cost < best) {
            best = cost
            lx0 = cx0
            ly0 = cy0
          }
        }
      var lsx = rcx - dW / (2 * zE),
        lsy = rcy - dH / (2 * zE)
      WIN.push({
        x0: lx0,
        y0: ly0,
        x1: lx0 + dW,
        y1: ly0 + dH,
        sx0: lsx,
        sy0: lsy,
        z: zE,
        fine: rg0.kind === 'gesicht'
      })
      MARK = { x0: lsx, y0: lsy, x1: lsx + dW / zE, y1: lsy + dH / zE }
    } else {
      WIN.push({ x0: wx0, y0: wy0, x1: wx1, y1: wy1, sx0: wx0 + wsx, sy0: wy0 + wsy, z: 1 })
    }
    WIN = applyWin(WIN, ex, w, h)
    if (ex && ex.winClear) MARK = null
    for (var wq0 = 0; wq0 < WIN.length; wq0++) {
      WIN[wq0].src =
        WIN[wq0].z > 1.2 ? boxBlur(L, w, h, Math.max(1, Math.round(coarse / (2 * WIN[wq0].z)))) : LB
    }
  }
  var c15 = Math.cos(0.2618 + dA),
    s15 = Math.sin(0.2618 + dA),
    c45 = Math.cos(0.7854 + dA),
    s45 = Math.sin(0.7854 + dA)
  var fineS = Math.max(1.2, s * 0.55)
  var c75 = Math.cos(1.309 + dA),
    s75 = Math.sin(1.309 + dA),
    cm45 = Math.cos(-0.7854 + dA),
    sm45 = Math.sin(-0.7854 + dA)
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4
      var br = b[i],
        bg = b[i + 1],
        bb = b[i + 2]
      var lum = clamp01(((0.2126 * br + 0.7152 * bg + 0.0722 * bb) / 255 - lvB) * lvA)
      var dark = clamp01((1 - lum) * 1.1 - 0.05)
      var r, g, bl, cov, k
      if (id === 'duotone') {
        cov = dotCov(x, y, c45, s45, s, dark)
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'verlauf') {
        var tl = clamp01((lum - 0.04) / 0.92),
          m0,
          m1,
          f
        if (tl < 0.5) {
          m0 = I1
          m1 = I2
          f = tl * 2
        } else {
          m0 = I2
          m1 = PA
          f = (tl - 0.5) * 2
        }
        r = m0[0] + (m1[0] - m0[0]) * f
        g = m0[1] + (m1[1] - m0[1]) * f
        bl = m0[2] + (m1[2] - m0[2]) * f
        cov = 0.35 * dotCov(x, y, c45, s45, s, dark * 0.8)
        r *= 1 - cov * (1 - I1[0] / 255)
        g *= 1 - cov * (1 - I1[1] / 255)
        bl *= 1 - cov * (1 - I1[2] / 255)
      } else if (id === 'druck') {
        k = 0.7 * dotCov(x, y, c45, s45, s, dark * 0.9)
        r = a[i] * (1 - k * (1 - I1[0] / 255))
        g = a[i + 1] * (1 - k * (1 - I1[1] / 255))
        bl = a[i + 2] * (1 - k * (1 - I1[2] / 255))
      } else if (id === 'farbraster') {
        cov = dotCov(x, y, c45, s45, s, clamp01(dark * 1.05 + 0.08))
        r = PA[0] + (br * 0.8 - PA[0]) * cov
        g = PA[1] + (bg * 0.8 - PA[1]) * cov
        bl = PA[2] + (bb * 0.8 - PA[2]) * cov
      } else if (id === 'riso') {
        var j = (Math.max(0, y - 1) * w + Math.max(0, x - 2)) * 4
        var lum2 = clamp01(((0.2126 * b[j] + 0.7152 * b[j + 1] + 0.0722 * b[j + 2]) / 255 - lvB) * lvA)
        var c1 = dotCov(x, y, c15, s15, s, clamp01((0.62 - lum) / 0.62))
        var c2 = dotCov(x, y, c75, s75, s, clamp01((1 - lum2) * 0.9))
        r = PA[0] * (1 - c1 * (1 - I1[0] / 255)) * (1 - c2 * (1 - I2[0] / 255))
        g = PA[1] * (1 - c1 * (1 - I1[1] / 255)) * (1 - c2 * (1 - I2[1] / 255))
        bl = PA[2] * (1 - c1 * (1 - I1[2] / 255)) * (1 - c2 * (1 - I2[2] / 255))
      } else if (id === 'linien') {
        cov = lineCov(x, y, 1, 0, s, clamp01(dark * 1.05 + 0.05))
        r = PA[0] + (br * 0.8 - PA[0]) * cov
        g = PA[1] + (bg * 0.8 - PA[1]) * cov
        bl = PA[2] + (bb * 0.8 - PA[2]) * cov
      } else if (id === 'farbblock' || id === 'verlaufraster' || id === 'fokus' || id === 'streifen') {
        // Base: duotone dots, Farbe 1 on Papier.
        cov = dotCov(x, y, c45, s45, s, dark)
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
        if (id === 'farbblock') {
          var sd = ((bflip ? w - 1 - x : x) - bx0) * bnx + (y - h) * bny
          var inB = clamp01(sd + 0.5)
          if (inB > 0) {
            var cb = dotCov(x, y, c45, s45, s, clamp01(dark * 0.95))
            var qr = I2[0] + (I1[0] - I2[0]) * cb,
              qg = I2[1] + (I1[1] - I2[1]) * cb,
              qb = I2[2] + (I1[2] - I2[2]) * cb
            r += (qr - r) * inB
            g += (qg - g) * inB
            bl += (qb - bl) * inB
          }
        } else if (id === 'verlaufraster') {
          var t = clamp01(
            ((gflipX ? 1 - x / w : x / w) * 0.55 + (gflipY ? 1 - y / h : y / h) * 0.75 - 0.62) / 0.55
          )
          var cp = t > 0 ? dotCov(x, y, c15, s15, bigS, Math.pow(t, 1.4)) : 0
          r += (I2[0] - r) * cp
          g += (I2[1] - g) * cp
          bl += (I2[2] - bl) * cp
        } else if (id === 'fokus') {
          var dd = Math.sqrt((x - fx) * (x - fx) + (y - fy) * (y - fy))
          var inner = clamp01(R - dd + 0.5),
            ring = clamp01(R + ringW - dd + 0.5) - inner
          var gr = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
          var pr = Math.min(255, (a[i] - gr) * 1.1 + gr),
            pg = Math.min(255, (a[i + 1] - gr) * 1.1 + gr),
            pb = Math.min(255, (a[i + 2] - gr) * 1.1 + gr)
          r += (pr - r) * inner
          g += (pg - g) * inner
          bl += (pb - bl) * inner
          r += (I2[0] - r) * ring
          g += (I2[1] - g) * ring
          bl += (I2[2] - bl) * ring
        } else {
          if (Math.floor((svert ? x : y) / band) % 2 === sphase) {
            r = a[i]
            g = a[i + 1]
            bl = a[i + 2]
          }
        }
      } else if (id === 'doppeldruck') {
        var ls = clamp01(((0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]) / 255 - lvB) * lvA)
        var jx = Math.min(w - 1, Math.max(0, x + odx)),
          jy = Math.min(h - 1, Math.max(0, y + ody)),
          jj = (jy * w + jx) * 4
        var lof = clamp01(((0.2126 * a[jj] + 0.7152 * a[jj + 1] + 0.0722 * a[jj + 2]) / 255 - lvB) * lvA)
        var t1 = ex && ex.t1 != null ? ex.t1 : 0.42,
          t2 = ex && ex.t2 != null ? ex.t2 : 0.72,
          gr = ex && ex.grain != null ? ex.grain : 0.15
        // ex.contrast (0.1 .. 1): how hard the plate edges are; ex.ink (0 .. 1): opacity of both inks.
        var ki = ex && ex.ink != null ? ex.ink : 1,
          d1,
          d2
        if (ex && ex.contrast != null) {
          // Ramp centred on the threshold: low contrast gives soft, photographic plates.
          d1 = clamp01(0.5 + (t1 - ls) * 7 * ex.contrast) * ki
          d2 = clamp01(0.5 + (t2 - lof) * 5 * ex.contrast) * ki
        } else {
          d1 = clamp01((t1 - ls) * 7) * ki
          d2 = clamp01((t2 - lof) * 5) * ki
        }
        // Fine grain inside the flats so it still reads as print.
        d1 *= 1 - gr + gr * dotCov(x, y, c45, s45, s, 0.5)
        d2 *= 1 - gr + gr * dotCov(x, y, c15, s15, s, 0.5)
        r = PA[0] * (1 - d1 * (1 - I1[0] / 255)) * (1 - d2 * (1 - I2[0] / 255))
        g = PA[1] * (1 - d1 * (1 - I1[1] / 255)) * (1 - d2 * (1 - I2[1] / 255))
        bl = PA[2] * (1 - d1 * (1 - I1[2] / 255)) * (1 - d2 * (1 - I2[2] / 255))
      } else if (id === 'ausfransen') {
        var m = Math.min(x, w - 1 - x, y, h - 1 - y)
        var te = clamp01(1 - m / edge)
        cov = te > 0 ? dotCov(x, y, c45, s45, s * 1.4, Math.pow(te, 1.6)) : 0
        r = a[i] + (PA[0] - a[i]) * cov
        g = a[i + 1] + (PA[1] - a[i + 1]) * cov
        bl = a[i + 2] + (PA[2] - a[i + 2]) * cov
      } else if (id === 'weingart') {
        var pw = y * w + x
        // Fine film: dots in Farbe 1 over the whole picture.
        var f1 = dotCov(x, y, c45, s45, s, clamp01((1 - L[pw]) * 0.95))
        var f2 = 0,
          f3 = 0,
          win = null
        for (var wq = 0; wq < WIN.length; wq++) {
          var W0 = WIN[wq]
          if (x >= W0.x0 && x < W0.x1 && y >= W0.y0 && y < W0.y1) {
            win = W0
            break
          }
        }
        if (win) {
          // Coarse film in Farbe 2 showing the mapped (possibly enlarged) part of the picture.
          var sxw = Math.min(w - 1, Math.max(0, Math.round(win.sx0 + (x - win.x0) / win.z)))
          var syw = Math.min(h - 1, Math.max(0, Math.round(win.sy0 + (y - win.y0) / win.z)))
          // Faces get a finer screen than the picture around them, from the sharp picture, so
          // the person stays recognisable; other motifs get the coarse one.
          if (win.fine) {
            f2 = dotCov(x, y, c45, s45, fineS, clamp01((1 - L[syw * w + sxw]) * 1.05))
            f1 = 0
          } else f2 = dotCov(x, y, 1, 0, coarse, clamp01((1 - win.src[syw * w + sxw]) * 1.1))
          if (win.fine) {
            if (win.z > 1.2 && Math.min(x - win.x0, win.x1 - 1 - x, y - win.y0, win.y1 - 1 - y) < markW)
              f1 = 1
          } else if (win.z > 1.2) {
            f1 = 0.45 * dotCov(x, y, c45, s45, s, clamp01(1 - L[syw * w + sxw]))
            var fd = Math.min(x - win.x0, win.x1 - 1 - x, y - win.y0, win.y1 - 1 - y)
            if (fd < markW) f1 = 1
          } else {
            f1 *= 0.55
          }
        } else if (!(ex && ex.band === false) && y >= wbandY0 && y < wbandY1) {
          // Band with a slightly rotated line film: moiré against the dot film.
          f3 = lineCov(x, y, c7, s7, s * 1.15, clamp01((1 - L[pw]) * 0.9 + 0.1))
        }
        if (MARK && !win) {
          // Thin outline in Farbe 2 around the detail the magnifier shows.
          var inO = x >= MARK.x0 - markW && x < MARK.x1 + markW && y >= MARK.y0 - markW && y < MARK.y1 + markW
          var inI = x >= MARK.x0 && x < MARK.x1 && y >= MARK.y0 && y < MARK.y1
          if (inO && !inI) f2 = 1
        }
        var K1 = I1,
          K2 = I2,
          KP = PA
        if (ex && ex.real) {
          realInks(a, pw * 4, win ? (syw * w + sxw) * 4 : pw * 4, RJ1, RJ2, RJP)
          K1 = RJ1
          K2 = RJ2
          KP = RJP
        }
        r = KP[0] * (1 - f1 * (1 - K1[0] / 255)) * (1 - f2 * (1 - K2[0] / 255)) * (1 - f3 * (1 - K2[0] / 255))
        g = KP[1] * (1 - f1 * (1 - K1[1] / 255)) * (1 - f2 * (1 - K2[1] / 255)) * (1 - f3 * (1 - K2[1] / 255))
        bl =
          KP[2] * (1 - f1 * (1 - K1[2] / 255)) * (1 - f2 * (1 - K2[2] / 255)) * (1 - f3 * (1 - K2[2] / 255))
      } else if (id === 'holzstich') {
        var ph = y * w + x
        var dk = clamp01((0.55 * (1 - lum) + 0.45 * (1 - L[ph])) * 1.12 - 0.06)
        // Lines bend along the broad tonal forms.
        var vh = (y * c30 - x * s30) / s + LB[ph] * 2.4
        vh = Math.abs(vh - Math.floor(vh) - 0.5) * s
        var hh = dk * s * 0.5
        cov = clamp01(hh - vh + 0.5) * Math.min(1, hh * 2)
        if (dk > 0.72) cov = Math.max(cov, lineCov(x, y, cm40, sm40, s, (dk - 0.72) * 2.2))
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'mezzotinto') {
        var nz = vnoise(x, y, Math.max(1, s * 0.45), 7 + nsd) * 0.6 + hash2(x, y, 11 + nsd) * 0.4
        var dm = 0.12 + Math.pow(dark, 1.1) * 0.78
        cov = clamp01((dm - nz) * 5 + 0.5)
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'stahlstich') {
        var TAU = 6.2832
        var wv = Math.sin((x / (s * wp1)) * TAU) * 0.45 + Math.sin(((x + y * 0.3) / (s * wp2)) * TAU) * 0.6
        var v1 = y / s + wv
        v1 = Math.abs(v1 - Math.floor(v1) - 0.5) * s
        var h1 = clamp01(dark * 1.05) * s * 0.48
        var e1 = clamp01(h1 - v1 + 0.5) * Math.min(1, h1 * 2)
        var wv2 = Math.sin((y / (s * 11)) * TAU) * 0.5
        var v2 = (x * 0.6 + y * 0.8) / (s * 1.3) + wv2
        v2 = Math.abs(v2 - Math.floor(v2) - 0.5) * s * 1.3
        var h2 = clamp01((0.55 - lum) / 0.55) * s * 0.55
        var e2 = clamp01(h2 - v2 + 0.5) * Math.min(1, h2 * 2)
        r = PA[0] * (1 - e1 * (1 - I1[0] / 255)) * (1 - e2 * (1 - I2[0] / 255))
        g = PA[1] * (1 - e1 * (1 - I1[1] / 255)) * (1 - e2 * (1 - I2[1] / 255))
        bl = PA[2] * (1 - e1 * (1 - I1[2] / 255)) * (1 - e2 * (1 - I2[2] / 255))
      } else if (id === 'spritz') {
        var gs = Math.max(1, Math.round(s * 0.35))
        var n1 =
          hash2(Math.floor(x / gs), Math.floor(y / gs), 3 + nsd) * 0.65 +
          vnoise(x, y, s * 1.6, 5 + nsd) * 0.35
        var n2 =
          hash2(Math.floor(x / gs), Math.floor(y / gs), 17 + nsd) * 0.65 +
          vnoise(x, y, s * 1.6, 19 + nsd) * 0.35
        var sp1 = clamp01((Math.pow(clamp01((0.6 - lum) / 0.6), 0.9) * 0.9 - n1) * 8 + 0.5)
        var sp2 = clamp01((clamp01((0.85 - lum) * 1.8) * 0.9 - n2) * 8 + 0.5)
        r = PA[0] * (1 - sp1 * (1 - I1[0] / 255)) * (1 - sp2 * (1 - I2[0] / 255))
        g = PA[1] * (1 - sp1 * (1 - I1[1] / 255)) * (1 - sp2 * (1 - I2[1] / 255))
        bl = PA[2] * (1 - sp1 * (1 - I1[2] / 255)) * (1 - sp2 * (1 - I2[2] / 255))
      } else if (id === 'photochrom') {
        var pc = y * w + x,
          tp = clamp01(0.5 * L[pc] + 0.5 * lum)
        tp = tp * tp * (3 - 2 * tp)
        var m0p, m1p, fp
        if (tp < 0.55) {
          m0p = I1
          m1p = [(I1[0] + PA[0] * 3) / 4, (I1[1] + PA[1] * 3) / 4, (I1[2] + PA[2] * 3) / 4]
          fp = tp / 0.55
        } else {
          m0p = [(I1[0] + PA[0] * 3) / 4, (I1[1] + PA[1] * 3) / 4, (I1[2] + PA[2] * 3) / 4]
          m1p = PA
          fp = (tp - 0.55) / 0.45
        }
        var grp = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2],
          gn = (hash2(x, y, 53 + nsd) - 0.5) * 10
        r = m0p[0] + (m1p[0] - m0p[0]) * fp + (a[i] - grp) * 0.45 + gn
        g = m0p[1] + (m1p[1] - m0p[1]) * fp + (a[i + 1] - grp) * 0.45 + gn
        bl = m0p[2] + (m1p[2] - m0p[2]) * fp + (a[i + 2] - grp) * 0.45 + gn
      } else if (id === 'cyano') {
        var tc = Math.pow(L[y * w + x], 0.85)
        var mc = Math.min(x, w - 1 - x, y, h - 1 - y)
        var rough =
          vnoise(x, y, minWH * 0.04, 9 + nsd) * 0.6 + vnoise(x * 3, y * 0.4, minWH * 0.02, 13 + nsd) * 0.4
        var inC = clamp01((mc - minWH * (0.03 + 0.07 * rough)) / 2)
        var gc = (hash2(x, y, 61 + nsd) - 0.5) * 14
        r = PA[0] + (CY[0] + (PA[0] - CY[0]) * tc - PA[0]) * inC + gc * inC
        g = PA[1] + (CY[1] + (PA[1] - CY[1]) * tc - PA[1]) * inC + gc * inC
        bl = PA[2] + (CY[2] + (PA[2] - CY[2]) * tc - PA[2]) * inC + gc * inC
      } else if (id === 'kopie') {
        var pk = y * w + x
        var tn = (hash2(x, y, 21 + nsd) - 0.5) * 0.16 + (vnoise(x, y, s * 2, 23 + nsd) - 0.5) * 0.18
        cov = clamp01((0.4 - L[pk] - tn) * 14 + 0.5)
        var sg = Math.max(1, Math.round(s * 0.4))
        if (hash2(Math.floor(x / sg), Math.floor(y / sg), 27 + nsd) < 0.006) cov = 1
        var colk = Math.floor(x / Math.max(1, s * 0.5))
        if (hash2(colk, 0, 31 + nsd) < 0.012) cov = Math.max(cov, 0.75 * vnoise(colk, y, h * 0.15, 33 + nsd))
        var mk = Math.min(x, w - 1 - x, y, h - 1 - y)
        cov = Math.max(cov, clamp01(minWH * (0.015 + 0.035 * vnoise(x, y, minWH * 0.06, 35 + nsd)) - mk))
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'fax') {
        var lhf = s * 1.25,
          rowf = Math.floor(y / lhf)
        var jit =
          (hash2(rowf, 0, 41 + nsd) < 0.07 ? (hash2(rowf, 1, 43 + nsd) - 0.5) * s * 8 : 0) +
          Math.sin(rowf * 0.37) * s * 0.4
        var xf = Math.min(w - 1, Math.max(0, Math.round(x - jit))),
          jf = (y * w + xf) * 4
        var lf = clamp01(((0.2126 * b[jf] + 0.7152 * b[jf + 1] + 0.0722 * b[jf + 2]) / 255 - lvB) * lvA)
        var bright = (hash2(rowf, 2, 47 + nsd) - 0.5) * 0.14
        cov =
          hash2(rowf, 3, 49 + nsd) < 0.025 ? 0 : lineCov(x, y, 1, 0, lhf, clamp01((1 - lf) * 1.08 + bright))
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'dither') {
        cov = DG[Math.floor(y / dpx) * gw + Math.floor(x / dpx)]
        r = PA[0] + (I1[0] - PA[0]) * cov
        g = PA[1] + (I1[1] - PA[1]) * cov
        bl = PA[2] + (I1[2] - PA[2]) * cov
      } else if (id === 'teletext') {
        var sub = Math.max(2, s * 2.2),
          tx = Math.floor(x / sub),
          ty = Math.floor(y / sub)
        var tcx = Math.min(w - 1, Math.floor((tx + 0.5) * sub)),
          tcy = Math.min(h - 1, Math.floor((ty + 0.5) * sub)),
          jt = (tcy * w + tcx) * 4
        var lt = clamp01(((0.2126 * b[jt] + 0.7152 * b[jt + 1] + 0.0722 * b[jt + 2]) / 255 - lvB) * lvA)
        var colt = lt < 0.36 ? I1 : lt < 0.68 ? I2 : PA
        var gap = sub * 0.14
        if (x - tx * sub < gap || y - ty * sub < gap) colt = I1
        r = colt[0]
        g = colt[1]
        bl = colt[2]
      } else {
        var l1 = lineCov(x, y, c45, s45, s, clamp01(dark * 1.15 - 0.1))
        var l2 = lineCov(x, y, cm45, sm45, s, clamp01((0.5 - lum) / 0.5))
        r = PA[0] * (1 - l1 * (1 - I1[0] / 255)) * (1 - l2 * (1 - I2[0] / 255))
        g = PA[1] * (1 - l1 * (1 - I1[1] / 255)) * (1 - l2 * (1 - I2[1] / 255))
        bl = PA[2] * (1 - l1 * (1 - I1[2] / 255)) * (1 - l2 * (1 - I2[2] / 255))
      }
      // Blend with the original (slightly desaturated) by strength.
      var gray = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
      var or = a[i] + (gray - a[i]) * 0.15,
        og = a[i + 1] + (gray - a[i + 1]) * 0.15,
        ob = a[i + 2] + (gray - a[i + 2]) * 0.15
      o[i] = or + (r - or) * strength
      o[i + 1] = og + (g - og) * strength
      o[i + 2] = ob + (bl - ob) * strength
      o[i + 3] = 255
    }
  }
  return out
}

// Dot size parameter for dotCov that covers the fraction 'area' of a cell: a round dot covers about
// pi/2 * d of the cell until neighbours touch (d = 0.5), then the corners fill up to d = 1.
function dotForArea(area) {
  return area < 0.785 ? area / 1.5708 : 0.5 + ((area - 0.785) / 0.215) * 0.5
}

// One channel of a colour halftone: dots of colour D on gaps of colour G, where D is chosen so that
// the mix over a cell (dot area 'area') averages back to the photo's colour T.
function chMix(T, G, area, cov) {
  // Keep the gap within the range from which a dot colour of 0..255 can still reach T.
  if (area < 0.999) {
    var gHi = T / (1 - area),
      gLo = (T - 255 * area) / (1 - area)
    G = G > gHi ? gHi : G < gLo ? gLo : G
  }
  var D = area > 0.001 ? (T - G * (1 - area)) / area : T
  D = D < 0 ? 0 : D > 255 ? 255 : D
  return G + (D - G) * cov
}

// V3 looks: the photo keeps its colours.
// ex.base 'farbraster': dots in the photo's own colours on paper (gap tinted by ex.gap).
// ex.base 'overlay': the photo stays, a dot screen in ex.ocol lies on top (opacity ex.alpha).
// A window (ex.mode lupe | ort | collage | aus) shows the picture with a coarser screen,
// either in the same colours (ex.winColor 'same') or in the overlay colour ('overlay').
function renderColorLook(src, blurS, blurC, w, h, s, vary, ex) {
  var vOn = vary != null
  var rv = function (k) {
    return vOn ? hash2(vary | 0, k, 977) : 0.5
  }
  var dA = vOn ? (rv(1) - 0.5) * 0.8 : 0
  if (vOn) s *= 0.82 + rv(2) * 0.36
  var a = src.data,
    b = blurS.data,
    bc = blurC.data,
    minWH = Math.min(w, h)
  // Auto levels on the fine blur, as in V2, plus the brightness slider.
  var hist = new Uint32Array(256),
    cnt = 0
  for (var q = 0; q < b.length; q += 16) {
    hist[Math.round(0.2126 * b[q] + 0.7152 * b[q + 1] + 0.0722 * b[q + 2])]++
    cnt++
  }
  var acc = 0,
    lo = 0,
    hi = 255
  for (q = 0; q < 256; q++) {
    acc += hist[q]
    if (acc >= cnt * 0.01) {
      lo = q
      break
    }
  }
  acc = 0
  for (q = 255; q >= 0; q--) {
    acc += hist[q]
    if (acc >= cnt * 0.01) {
      hi = q
      break
    }
  }
  if (hi - lo < 40) {
    lo = Math.max(0, lo - 20)
    hi = Math.min(255, hi + 20)
  }
  var lvA = 255 / (hi - lo),
    lvB = lo / 255
  if (ex.bright) lvB -= ex.bright / lvA
  var lumOf = function (arr, j) {
    return clamp01(((0.2126 * arr[j] + 0.7152 * arr[j + 1] + 0.0722 * arr[j + 2]) / 255 - lvB) * lvA)
  }
  var PA = ex.paper,
    OC = ex.ocol,
    gapT = ex.gap,
    satF = 1 + ex.sat,
    bOff = ex.bright * 120,
    alpha = ex.alpha
  var T = [0, 0, 0]
  // Photo colour at byte offset j, with saturation and brightness applied.
  var tone = function (arr, j) {
    var r = arr[j],
      g = arr[j + 1],
      bl = arr[j + 2],
      gr = 0.2126 * r + 0.7152 * g + 0.0722 * bl
    T[0] = Math.max(0, Math.min(255, gr + (r - gr) * satF + bOff))
    T[1] = Math.max(0, Math.min(255, gr + (g - gr) * satF + bOff))
    T[2] = Math.max(0, Math.min(255, gr + (bl - gr) * satF + bOff))
  }
  var c45 = Math.cos(0.7854 + dA),
    s45 = Math.sin(0.7854 + dA)
  var coarse = s * (ex.coarse || 4.5)
  // Windows, as in the Basler Rasterfilm of V2: each maps a destination rectangle to a source rectangle.
  var WIN = [],
    MARK = null,
    markW = Math.max(1.5, minWH * 0.006)
  var gcx = w / 12,
    gcy = h / 8
  var snapX = function (v) {
      return Math.round(v / gcx) * gcx
    },
    snapY = function (v) {
      return Math.round(v / gcy) * gcy
    }
  var regs = ex.regions || [],
    mode = ex.mode || 'ort'
  if (mode !== 'aus') {
    if (regs.length && mode === 'ort') {
      for (var rq = 0; rq < Math.min(3, regs.length); rq++) {
        var rg = regs[rq]
        var ox0 = snapX((rg.x - rg.w * 0.12) * w),
          oy0 = snapY((rg.y - rg.h * 0.12) * h)
        var ox1 = Math.max(ox0 + gcx, snapX((rg.x + rg.w * 1.12) * w)),
          oy1 = Math.max(oy0 + gcy, snapY((rg.y + rg.h * 1.12) * h))
        WIN.push({
          x0: ox0,
          y0: oy0,
          x1: ox1,
          y1: oy1,
          sx0: ox0,
          sy0: oy0,
          z: 1,
          fine: rg.kind === 'gesicht'
        })
      }
    } else if (regs.length && mode === 'lupe') {
      var rg0 = regs[0],
        zz = ex.zoom || 2.2
      var rcx = (rg0.x + rg0.w / 2) * w,
        rcy = (rg0.y + rg0.h / 2) * h
      var dW = Math.max(gcx * 3, Math.min(gcx * 6, Math.round((rg0.w * w * zz) / gcx) * gcx))
      var zE = dW / Math.max(1, rg0.w * w)
      var dH = Math.max(gcy * 3, Math.min(gcy * 7, Math.round((rg0.h * h * zE) / gcy) * gcy))
      var lx0 = 0,
        ly0 = 0,
        best = Infinity
      for (var cx0 = 0; cx0 + dW <= w + 1; cx0 += gcx)
        for (var cy0 = 0; cy0 + dH <= h + 1; cy0 += gcy) {
          var cost = 0
          for (var rr = 0; rr < regs.length; rr++) {
            var R0 = regs[rr],
              ax0 = (R0.x - R0.w * 0.1) * w,
              ay0 = (R0.y - R0.h * 0.1) * h,
              ax1 = (R0.x + R0.w * 1.1) * w,
              ay1 = (R0.y + R0.h * 1.1) * h
            var ovx = Math.max(0, Math.min(ax1, cx0 + dW) - Math.max(ax0, cx0)),
              ovy = Math.max(0, Math.min(ay1, cy0 + dH) - Math.max(ay0, cy0))
            cost += ((ovx * ovy) / Math.max(1, (ax1 - ax0) * (ay1 - ay0))) * 100
          }
          var ddx = (cx0 + dW / 2 - rcx) / w,
            ddy = (cy0 + dH / 2 - rcy) / h
          cost +=
            Math.sqrt(ddx * ddx + ddy * ddy) * 3 + (vOn ? hash2(cx0 | 0, cy0 | 0, (vary | 0) + 5) * 1.5 : 0)
          if (cost < best) {
            best = cost
            lx0 = cx0
            ly0 = cy0
          }
        }
      var lsx = rcx - dW / (2 * zE),
        lsy = rcy - dH / (2 * zE)
      WIN.push({
        x0: lx0,
        y0: ly0,
        x1: lx0 + dW,
        y1: ly0 + dH,
        sx0: lsx,
        sy0: lsy,
        z: zE,
        fine: rg0.kind === 'gesicht'
      })
      MARK = { x0: lsx, y0: lsy, x1: lsx + dW / zE, y1: lsy + dH / zE }
    } else {
      var wx0 = (vOn ? (rv(12) < 0.5 ? 0.5 + rv(13) * 0.08 : 0.02 + rv(13) * 0.08) : 0.5) * w,
        wx1 = wx0 + (vOn ? 0.36 + rv(14) * 0.1 : 0.44) * w
      var wy0 = (vOn ? 0.04 + rv(15) * 0.3 : 0.08) * h,
        wy1 = wy0 + (vOn ? 0.45 + rv(16) * 0.2 : 0.62) * h
      var wsx = Math.round((vOn ? (rv(17) - 0.5) * 0.5 : -0.22) * w),
        wsy = Math.round((vOn ? (rv(18) - 0.5) * 0.3 : 0.08) * h)
      WIN.push({ x0: wx0, y0: wy0, x1: wx1, y1: wy1, sx0: wx0 + wsx, sy0: wy0 + wsy, z: 1 })
    }
    WIN = applyWin(WIN, ex, w, h)
    if (ex.winClear) MARK = null
  }
  var same = ex.winColor !== 'overlay'
  var out = new ImageData(w, h),
    o = out.data
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4,
        r,
        g,
        bl,
        cov,
        area
      var lum = lumOf(b, i),
        dark = clamp01((1 - lum) * 1.1 - 0.05)
      if (ex.base === 'overlay') {
        tone(a, i)
        var fol = ex.follow === 'licht' ? clamp01(lum * 1.05 - 0.05) : ex.follow === 'gleich' ? 0.3 : dark
        cov = alpha * dotCov(x, y, c45, s45, s, clamp01(fol * 0.9))
        r = T[0] + (OC[0] - T[0]) * cov
        g = T[1] + (OC[1] - T[1]) * cov
        bl = T[2] + (OC[2] - T[2]) * cov
      } else {
        tone(b, i)
        area = 0.18 + 0.72 * dark
        cov = dotCov(x, y, c45, s45, s, dotForArea(area))
        r = chMix(T[0], PA[0] + (T[0] - PA[0]) * gapT, area, cov)
        g = chMix(T[1], PA[1] + (T[1] - PA[1]) * gapT, area, cov)
        bl = chMix(T[2], PA[2] + (T[2] - PA[2]) * gapT, area, cov)
      }
      var win = null
      for (var wq = 0; wq < WIN.length; wq++) {
        var W0 = WIN[wq]
        if (x >= W0.x0 && x < W0.x1 && y >= W0.y0 && y < W0.y1) {
          win = W0
          break
        }
      }
      if (win) {
        var sxw = Math.min(w - 1, Math.max(0, Math.round(win.sx0 + (x - win.x0) / win.z)))
        var syw = Math.min(h - 1, Math.max(0, Math.round(win.sy0 + (y - win.y0) / win.z)))
        var j = (syw * w + sxw) * 4,
          arr = win.fine ? a : win.z > 1.2 ? b : bc
        var dk = clamp01((1 - lumOf(arr, j)) * 1.1 - 0.05)
        tone(arr, j)
        if (win.fine) {
          // Faces: a finer screen than around them, from the sharp photo, so the person stays recognisable.
          var fs = Math.max(1.2, s * 0.55)
          if (same || ex.base !== 'overlay') {
            area = 0.18 + 0.72 * dk
            cov = dotCov(x, y, c45, s45, fs, dotForArea(area))
            r = chMix(T[0], PA[0] + (T[0] - PA[0]) * gapT, area, cov)
            g = chMix(T[1], PA[1] + (T[1] - PA[1]) * gapT, area, cov)
            bl = chMix(T[2], PA[2] + (T[2] - PA[2]) * gapT, area, cov)
          } else {
            cov = alpha * 0.7 * dotCov(x, y, c45, s45, fs, clamp01(dk * 0.9))
            r = T[0] + (OC[0] - T[0]) * cov
            g = T[1] + (OC[1] - T[1]) * cov
            bl = T[2] + (OC[2] - T[2]) * cov
          }
        } else if (same) {
          // Coarser screen, straight (0°) against the fine 45° screen, in the photo's own colours.
          var gw2 = Math.max(gapT, 0.15)
          area = 0.18 + 0.72 * dk
          cov = dotCov(x, y, 1, 0, coarse, dotForArea(area))
          r = chMix(T[0], PA[0] + (T[0] - PA[0]) * gw2, area, cov)
          g = chMix(T[1], PA[1] + (T[1] - PA[1]) * gw2, area, cov)
          bl = chMix(T[2], PA[2] + (T[2] - PA[2]) * gw2, area, cov)
        } else {
          // Coarse dots in the overlay colour over a paled copy of the picture.
          var pr = T[0] + (PA[0] - T[0]) * 0.5,
            pg = T[1] + (PA[1] - T[1]) * 0.5,
            pb = T[2] + (PA[2] - T[2]) * 0.5
          cov = dotCov(x, y, 1, 0, coarse, clamp01(dk * 1.1))
          r = pr + (OC[0] - pr) * cov
          g = pg + (OC[1] - pg) * cov
          bl = pb + (OC[2] - pb) * cov
        }
        if (win.z > 1.2) {
          var fd = Math.min(x - win.x0, win.x1 - 1 - x, y - win.y0, win.y1 - 1 - y)
          if (fd < markW) {
            r = OC[0]
            g = OC[1]
            bl = OC[2]
          }
        }
      } else if (MARK) {
        var inO = x >= MARK.x0 - markW && x < MARK.x1 + markW && y >= MARK.y0 - markW && y < MARK.y1 + markW
        var inI = x >= MARK.x0 && x < MARK.x1 && y >= MARK.y0 && y < MARK.y1
        if (inO && !inI) {
          r = OC[0]
          g = OC[1]
          bl = OC[2]
        }
      }
      o[i] = r
      o[i + 1] = g
      o[i + 2] = bl
      o[i + 3] = 255
    }
  }
  return out
}

var FORMATS = [
  { id: '45', name: 'Hochformat 4:5', w: 1080, h: 1350 },
  { id: '34', name: 'Hochformat 3:4', w: 1080, h: 1440 },
  { id: '11', name: 'Quadrat 1:1', w: 1080, h: 1080 }
]

// Text helpers for canvas.
function wrapLines(ctx, text, maxW) {
  var words = String(text || '').split(/\s+/),
    lines = [],
    cur = ''
  for (var i = 0; i < words.length; i++) {
    var t = cur ? cur + ' ' + words[i] : words[i]
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur)
      cur = words[i]
    } else {
      cur = t
    }
  }
  if (cur) lines.push(cur)
  return lines
}
function fitText(ctx, text, weight, maxW, maxH, maxSize, minSize, lh) {
  for (var size = maxSize; size >= minSize; size -= 2) {
    ctx.font = weight + ' ' + size + 'px Roboto, sans-serif'
    var lines = wrapLines(ctx, text, maxW)
    if (lines.length * size * lh <= maxH) return { size: size, lines: lines }
  }
  ctx.font = weight + ' ' + minSize + 'px Roboto, sans-serif'
  var l = wrapLines(ctx, text, maxW),
    fitN = Math.max(1, Math.floor(maxH / (minSize * lh)))
  if (l.length > fitN) {
    l = l.slice(0, fitN)
    l[fitN - 1] = l[fitN - 1].replace(/\s*\S*$/, '') + ' …'
    // The caller can warn: words are missing on the picture.
    return { size: minSize, lines: l, cut: true }
  }
  return { size: minSize, lines: l }
}
function drawLines(ctx, fit, x, y, lh) {
  for (var i = 0; i < fit.lines.length; i++) ctx.fillText(fit.lines[i], x, y + fit.size * lh * i)
}
function pill(ctx, text, x, y, size, bg, fg) {
  ctx.font = '700 ' + size + 'px Roboto, sans-serif'
  var w = ctx.measureText(text).width + size * 1.2,
    h = size * 1.7
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.6, y + h / 2)
  ctx.textBaseline = 'alphabetic'
  return w
}

var LOGO_PATHS = [
  'M3288 6984 c-2 -1 -41 -5 -88 -9 -47 -4 -92 -8 -100 -10 -14 -2 -104 -15 -140 -20 -29 -4 -96 -17 -165 -32 -38 -8 -78 -16 -87 -18 -133 -27 -433 -126 -566 -186 -34 -16 -65 -29 -68 -29 -12 0 -265 -130 -339 -175 -205 -123 -450 -303 -566 -415 -9 -8 -38 -36 -65 -61 -74 -71 -193 -196 -254 -269 -30 -36 -57 -67 -60 -70 -13 -13 -123 -164 -172 -235 -260 -381 -477 -913 -544 -1332 -3 -19 -8 -45 -10 -57 -2 -11 -7 -41 -10 -66 -3 -25 -7 -55 -9 -67 -2 -12 -6 -57 -10 -100 -3 -43 -8 -94 -11 -113 -12 -86 -5 -419 11 -565 2 -16 7 -57 10 -90 11 -99 54 -320 85 -442 134 -511 384 -988 729 -1394 61 -71 323 -332 397 -394 214 -181 503 -366 759 -487 143 -67 369 -156 466 -182 30 -8 86 -24 124 -35 39 -11 81 -22 95 -25 161 -33 276 -55 325 -61 32 -4 68 -9 79 -11 131 -25 627 -24 801 1 17 2 50 7 75 10 71 8 137 20 333 60 10 2 27 7 37 10 10 3 27 8 37 10 316 72 760 273 1068 484 205 140 335 248 526 440 424 425 727 945 886 1521 43 158 60 234 88 415 3 22 8 45 10 51 25 77 26 871 0 914 -1 3 -6 32 -10 65 -3 33 -18 112 -31 175 -14 63 -27 126 -30 140 -12 61 -92 309 -144 450 -37 102 -143 323 -207 435 -44 77 -210 335 -222 345 -3 3 -26 32 -51 65 -126 166 -325 377 -486 514 -102 87 -108 92 -179 147 -48 37 -262 184 -268 184 -3 0 -34 17 -68 38 -176 107 -470 240 -674 305 -118 38 -288 84 -345 93 -19 3 -37 7 -40 9 -8 5 -175 33 -235 40 -27 3 -57 8 -65 10 -46 12 -611 30 -622 19z m-228 -1212 c14 -5 41 -26 60 -46 l34 -36 2 -288 c1 -158 4 -433 5 -611 l2 -323 30 -19 c36 -21 56 -14 127 51 221 201 555 224 879 61 143 -72 309 -220 417 -371 53 -74 85 -110 99 -110 12 0 48 33 233 211 195 189 364 304 503 343 180 52 377 55 539 9 54 -16 140 -52 150 -64 3 -3 11 -8 17 -10 7 -2 39 -26 72 -54 115 -98 183 -244 183 -390 0 -45 -6 -110 -12 -145 -30 -167 -153 -335 -298 -409 -46 -23 -163 -50 -197 -45 -11 2 -40 4 -65 5 -65 3 -175 43 -236 84 -76 52 -139 124 -233 262 -113 168 -150 195 -252 187 -51 -4 -182 -66 -254 -119 -122 -91 -224 -277 -285 -519 -24 -94 -24 -106 -6 -106 9 0 27 32 46 83 35 90 66 161 112 252 61 121 70 117 96 -42 31 -190 33 -211 37 -428 3 -205 -5 -308 -36 -442 -6 -27 -13 -58 -15 -70 -11 -59 -70 -219 -115 -313 -80 -167 -167 -289 -303 -425 -223 -222 -476 -360 -769 -420 -10 -2 -26 -6 -35 -9 -86 -25 -471 -26 -587 -1 -11 2 -37 7 -58 10 -271 38 -577 147 -747 266 l-54 38 -3 248 c-1 137 -5 815 -8 1508 -3 693 -7 1276 -9 1295 -3 19 -5 43 -5 52 -1 26 -56 83 -109 114 -155 89 -199 187 -140 310 37 79 53 87 590 293 327 125 371 140 436 150 51 7 122 0 162 -17z',
  'M3304 3936 c-45 -20 -80 -56 -109 -115 l-27 -53 5 -801 c2 -441 7 -811 10 -822 3 -11 10 -40 17 -65 34 -126 104 -190 208 -190 163 0 315 316 359 750 16 149 9 517 -11 630 -3 14 -7 41 -10 60 -31 210 -117 432 -207 534 -68 77 -159 105 -235 72z'
]
// The round «b» mark from bajour.ch (safari-pinned-tab.svg, 700 x 700 units): a circle with the b cut out.
// The b is filled with its own colour first so it stays legible on any picture.
var LOGO_COLORS = [
  { id: 'schwarz', name: 'Weiss auf Schwarz', circle: '#000000', b: '#ffffff' },
  { id: 'weiss', name: 'Schwarz auf Weiss', circle: '#ffffff', b: '#000000' },
  { id: 'pink', name: 'Pink', circle: 'ink2', b: 'paper' },
  { id: 'lila', name: 'Lila', circle: 'ink1', b: 'paper' },
  { id: 'papier', name: 'Papier', circle: 'paper', b: 'ink1' }
]
var LOGO_POS = [
  { id: 'tl', name: 'Oben links' },
  { id: 'tr', name: 'Oben rechts' },
  { id: 'tc', name: 'Oben Mitte' },
  { id: 'bl', name: 'Unten links' },
  { id: 'br', name: 'Unten rechts' },
  { id: 'bc', name: 'Unten Mitte' }
]
var LOGO_WHERE = [
  { id: 'alle', name: 'Alle Slides' },
  { id: 'erste', name: 'Nur Titel' },
  { id: 'rand', name: 'Titel & Schluss' }
]
function drawLogo(ctx, x, y, size, circleCol, bCol) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 700, size / 700)
  ctx.fillStyle = bCol
  ctx.beginPath()
  ctx.arc(350, 350, 330, 0, Math.PI * 2)
  ctx.fill()
  ctx.translate(0, 700)
  ctx.scale(0.1, -0.1)
  ctx.fillStyle = circleCol
  for (var i = 0; i < LOGO_PATHS.length; i++) ctx.fill(new Path2D(LOGO_PATHS[i]))
  ctx.restore()
}
var TEXT_COLORS = [
  { id: 'weiss', name: 'Weiss', v: '#ffffff' },
  { id: 'schwarz', name: 'Schwarz', v: '#1a1a1a' },
  { id: 'papier', name: 'Papier', v: 'paper' },
  { id: 'pink', name: 'Pink', v: 'ink2' },
  { id: 'lila', name: 'Lila', v: 'ink1' }
]
var BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export {
  LOGO_PATHS,
  LOOKS,
  COMBOS,
  FORMATS,
  LOGO_COLORS,
  LOGO_POS,
  LOGO_WHERE,
  TEXT_COLORS,
  BLANK,
  hexRgb,
  clamp01,
  findSalient,
  renderLook,
  renderLookPal,
  renderLookReal,
  renderColorLook,
  chMix,
  wrapLines,
  fitText,
  drawLines,
  pill,
  drawLogo
}
