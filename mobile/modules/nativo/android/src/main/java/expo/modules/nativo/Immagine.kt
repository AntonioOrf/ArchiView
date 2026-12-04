package expo.modules.nativo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.io.FileOutputStream
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

internal fun gradiExif(file: String): Int =
  when (ExifInterface(file).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
    ExifInterface.ORIENTATION_ROTATE_90 -> 90
    ExifInterface.ORIENTATION_ROTATE_180 -> 180
    ExifInterface.ORIENTATION_ROTATE_270 -> 270
    else -> 0
  }

internal val FILTRI = setOf("migliora", "grigi", "bn")

private fun percentile(h: LongArray, q: Double): Int {
  val totale = h.sum()
  var somma = 0L
  for (v in 0 until 256) {
    somma += h[v]
    if (somma >= totale * q) return v
  }
  return 255
}

private fun otsu(h: LongArray): Int {
  var totale = 0L
  var sommaTot = 0L
  for (v in 0 until 256) {
    totale += h[v]
    sommaTot += v * h[v]
  }
  var wB = 0L
  var sommaB = 0L
  var migliore = 0.0
  var soglia = 127
  for (v in 0 until 256) {
    wB += h[v]
    if (wB == 0L) continue
    val wF = totale - wB
    if (wF == 0L) break
    sommaB += v * h[v]
    val mB = sommaB.toDouble() / wB
    val mF = (sommaTot - sommaB).toDouble() / wF
    val tra = wB.toDouble() * wF * (mB - mF) * (mB - mF)
    if (tra > migliore) {
      migliore = tra
      soglia = v
    }
  }
  return soglia
}

private fun lutLivelli(basso: Int, alto: Int): IntArray {
  val ampiezza = max(1, alto - basso)
  return IntArray(256) { v -> floor((v - basso) * 255.0 / ampiezza + 0.5).toInt().coerceIn(0, 255) }
}

private const val RIGHE_STRISCIA = 256

private inline fun perStrisce(bmp: Bitmap, buf: IntArray, f: (Int, Int) -> Unit) {
  var y = 0
  while (y < bmp.height) {
    val n = min(RIGHE_STRISCIA, bmp.height - y)
    bmp.getPixels(buf, 0, bmp.width, 0, y, bmp.width, n)
    f(y, n * bmp.width)
    y += n
  }
}

internal fun applicaFiltro(bmp: Bitmap, filtro: String) {
  val buf = IntArray(bmp.width * min(RIGHE_STRISCIA, bmp.height))
  val h = LongArray(256)
  perStrisce(bmp, buf) { _, n ->
    for (i in 0 until n) {
      val c = buf[i]
      h[(77 * ((c shr 16) and 255) + 150 * ((c shr 8) and 255) + 29 * (c and 255)) shr 8]++
    }
  }
  val lut = when (filtro) {
    "migliora" -> lutLivelli(percentile(h, 0.01), percentile(h, 0.95))
    "bn" -> otsu(h).let { s -> IntArray(256) { if (it > s) 255 else 0 } }
    else -> IntArray(256) { it }
  }
  perStrisce(bmp, buf) { y, n ->
    for (i in 0 until n) {
      val c = buf[i]
      val r = (c shr 16) and 255
      val g = (c shr 8) and 255
      val b = c and 255
      val a = c and -0x1000000
      buf[i] = if (filtro == "migliora") {
        a or (lut[r] shl 16) or (lut[g] shl 8) or lut[b]
      } else {
        val v = lut[(77 * r + 150 * g + 29 * b) shr 8]
        a or (v shl 16) or (v shl 8) or v
      }
    }
    bmp.setPixels(buf, 0, bmp.width, 0, y, bmp.width, n / bmp.width)
  }
}

internal fun filtraFile(sorgente: String, filtro: String, dest: String, qualita: Int) {
  if (filtro !in FILTRI) throw CodedException("ERR_FILTRO", "filtro sconosciuto: $filtro", null)
  val gradi = gradiExif(sorgente)
  val bmp = BitmapFactory.decodeFile(sorgente, BitmapFactory.Options().apply {
    inMutable = true
    inPreferredConfig = Bitmap.Config.ARGB_8888
  }) ?: throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
  var uscita = bmp
  try {
    applicaFiltro(bmp, filtro)
    if (gradi != 0) uscita = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { setRotate(gradi.toFloat()) }, false)
    val finale = File(dest)
    val tmp = File(finale.parentFile, "${finale.name}.tmp")
    try {
      val ok = FileOutputStream(tmp).use { uscita.compress(Bitmap.CompressFormat.JPEG, qualita, it) }
      if (!ok) throw CodedException("ERR_SCRITTURA", "compressione JPEG fallita: $dest", null)
      if (!tmp.renameTo(finale)) throw CodedException("ERR_SCRITTURA", "impossibile scrivere $dest", null)
    } finally {
      tmp.delete()
    }
  } finally {
    if (uscita !== bmp) uscita.recycle()
    bmp.recycle()
  }
}

internal class Cache(val chiave: String, val fw: Int, val fh: Int, val w: Int, val h: Int, val rgb: ByteArray, val grigio: ByteArray)

private val blocco = Any()
private var cache: Cache? = null

internal fun libera() = synchronized(blocco) { cache = null }

internal fun <T> conFoto(file: String, sorgente: String, f: (Cache) -> T): T = synchronized(blocco) { f(carica(file, sorgente)) }

private fun campione(minimo: Int, lato: Int): Int {
  var s = 1
  while (lato / (s * 2) >= minimo) s *= 2
  return s
}

private fun carica(file: String, sorgente: String): Cache {
  val fi = File(file)
  val chiave = "$file|${fi.lastModified()}|${fi.length()}"
  cache?.let { if (it.chiave == chiave) return it }
  cache = null
  val gradi = gradiExif(file)
  val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(file, o)
  if (o.outWidth <= 0 || o.outHeight <= 0) throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
  val dritta = gradi % 180 == 0
  val fw = if (dritta) o.outWidth else o.outHeight
  val fh = if (dritta) o.outHeight else o.outWidth
  val bmp = BitmapFactory.decodeFile(file, BitmapFactory.Options().apply { inSampleSize = campione(1500, max(fw, fh)) })
    ?: throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
  try {
    val bw = bmp.width
    val bh = bmp.height
    val w = if (dritta) bw else bh
    val h = if (dritta) bh else bw
    val rgb = ByteArray(w * h * 3)
    val grigio = ByteArray(w * h)
    val riga = IntArray(bw)
    for (y in 0 until bh) {
      bmp.getPixels(riga, 0, bw, 0, y, bw, 1)
      for (x in 0 until bw) {
        val c = riga[x]
        val d = when (gradi) {
          90 -> x * w + (w - 1 - y)
          180 -> (bh - 1 - y) * w + (bw - 1 - x)
          270 -> (bw - 1 - x) * w + y
          else -> y * w + x
        }
        val r = (c shr 16) and 255
        val g = (c shr 8) and 255
        val b = c and 255
        rgb[3 * d] = r.toByte()
        rgb[3 * d + 1] = g.toByte()
        rgb[3 * d + 2] = b.toByte()
        grigio[d] = ((19595 * r + 38470 * g + 7471 * b + 0x8000) shr 16).toByte()
      }
    }
    return Cache(chiave, fw, fh, w, h, rgb, grigio).also { cache = it }
  } finally {
    bmp.recycle()
  }
}

internal fun regioneRGB(c: Cache, x0: Int, y0: Int, x1: Int, y1: Int): ByteArray {
  val w = x1 - x0
  val out = ByteArray(w * (y1 - y0) * 3)
  for (y in y0 until y1) System.arraycopy(c.rgb, (y * c.w + x0) * 3, out, (y - y0) * w * 3, w * 3)
  return out
}

private class Pesi(val da: IntArray, val w: Array<DoubleArray>)

private fun pesi(origine: Double, scala: Double, lim: Int, uscita: Int): Pesi {
  val fs = max(scala, 1.0)
  val da = IntArray(uscita)
  val w = Array(uscita) { i ->
    val c = origine + (i + 0.5) * scala
    var x0 = max(0, (c - fs + 0.5).toInt())
    val x1 = min(lim, (c + fs + 0.5).toInt())
    if (x1 <= x0) x0 = max(0, min(x0, lim - 1))
    val n = max(1, x1 - x0)
    da[i] = x0
    val k = DoubleArray(n) { j -> max(0.0, 1.0 - abs((j + x0 - c + 0.5) / fs)) }
    val somma = k.sum()
    if (somma > 0) for (j in 0 until n) k[j] /= somma else k[0] = 1.0
    k
  }
  return Pesi(da, w)
}

private fun regione(src: ByteArray, sw: Int, ch: Int, px: Pesi, py: Pesi, cx0: Int, cx1: Int, cy0: Int, cy1: Int): ByteArray {
  var riga0 = Int.MAX_VALUE
  var riga1 = 0
  for (i in cy0 until cy1) {
    riga0 = min(riga0, py.da[i])
    riga1 = max(riga1, py.da[i] + py.w[i].size)
  }
  val ow = cx1 - cx0
  val tmp = FloatArray(max(0, riga1 - riga0) * ow * ch)
  for (y in riga0 until riga1) {
    val base = y * sw
    val dest = (y - riga0) * ow
    for (i in cx0 until cx1) {
      val k = px.w[i]
      val da = px.da[i]
      for (c in 0 until ch) {
        var s = 0.0
        for (j in k.indices) s += k[j] * (src[(base + da + j) * ch + c].toInt() and 255)
        tmp[(dest + i - cx0) * ch + c] = s.toFloat()
      }
    }
  }
  val riga = ow * ch
  val out = ByteArray((cy1 - cy0) * riga)
  for (y in cy0 until cy1) {
    val k = py.w[y]
    val da = py.da[y] - riga0
    for (i in 0 until riga) {
      var s = 0.0
      for (j in k.indices) s += k[j] * tmp[(da + j) * riga + i]
      out[(y - cy0) * riga + i] = (s + 0.5).toInt().coerceIn(0, 255).toByte()
    }
  }
  return out
}

internal fun ridimensiona(src: ByteArray, sw: Int, sh: Int, ch: Int, x0: Double, y0: Double, x1: Double, y1: Double, ow: Int, oh: Int): ByteArray =
  regione(src, sw, ch, pesi(x0, (x1 - x0) / ow, sw, ow), pesi(y0, (y1 - y0) / oh, sh, oh), 0, ow, 0, oh)

private const val CAMPIONI = 64
private const val SPOSTAMENTO_MAX = 0.02
private const val PENALITA = 4.0
private const val PUNTEGGIO_MIN = 8.0
private const val TAGLIO = 25.0
private const val SIGMA = 0.8
private val PASSATE = listOf(750 to 0.02, 1500 to 0.008)

private const val RAGGIO = 3
private const val RIQUADRO = 32
private val KERNEL = DoubleArray(2 * RAGGIO + 1) { exp(-((it - RAGGIO) * (it - RAGGIO)) / (2 * SIGMA * SIGMA)) }
  .let { kd -> val somma = kd.sum(); FloatArray(kd.size) { (kd[it] / somma).toFloat() } }

private class Grigio(val c: Cache, val w: Int, val h: Int) {
  private val px = pesi(0.0, c.w.toDouble() / w, c.w, w)
  private val py = pesi(0.0, c.h.toDouble() / h, c.h, h)
  private val d = FloatArray(w * h)
  private val colonne = (w + RIQUADRO - 1) / RIQUADRO
  private val fatti = BooleanArray(colonne * ((h + RIQUADRO - 1) / RIQUADRO))

  fun at(x: Int, y: Int): Float {
    val bx = x / RIQUADRO
    val by = y / RIQUADRO
    if (!fatti[by * colonne + bx]) {
      calcola(bx, by)
      fatti[by * colonne + bx] = true
    }
    return d[y * w + x]
  }

  private fun calcola(bx: Int, by: Int) {
    val x0 = bx * RIQUADRO
    val y0 = by * RIQUADRO
    val x1 = min(w, x0 + RIQUADRO)
    val y1 = min(h, y0 + RIQUADRO)
    val rx0 = max(0, x0 - RAGGIO)
    val rx1 = min(w, x1 + RAGGIO)
    val ry0 = max(0, y0 - RAGGIO)
    val ry1 = min(h, y1 + RAGGIO)
    val g = regione(c.grigio, c.w, 1, px, py, rx0, rx1, ry0, ry1)
    val rw = rx1 - rx0
    val lw = x1 - x0
    val tmp = FloatArray((ry1 - ry0) * lw)
    for (y in ry0 until ry1) {
      val o = (y - ry0) * rw - rx0
      for (x in x0 until x1) {
        var s = 0f
        if (x >= RAGGIO && x < w - RAGGIO) for (j in KERNEL.indices) s += KERNEL[j] * (g[o + x + j - RAGGIO].toInt() and 255)
        else for (j in KERNEL.indices) s += KERNEL[j] * (g[o + (x + j - RAGGIO).coerceIn(0, w - 1)].toInt() and 255)
        tmp[(y - ry0) * lw + x - x0] = s
      }
    }
    for (y in y0 until y1) {
      for (x in x0 until x1) {
        var s = 0f
        for (j in KERNEL.indices) s += KERNEL[j] * tmp[((y + j - RAGGIO).coerceIn(0, h - 1) - ry0) * lw + x - x0]
        d[y * w + x] = Math.rint(s.toDouble()).toFloat()
      }
    }
  }
}

private fun grigio(c: Cache, lato: Int): Grigio {
  val s = lato.toDouble() / max(c.fw, c.fh)
  return Grigio(c, Math.rint(c.fw * s).toInt(), Math.rint(c.fh * s).toInt())
}

private fun campiona(g: Grigio, x: Double, y: Double): Double {
  val cx = x.coerceIn(0.0, g.w - 1.001)
  val cy = y.coerceIn(0.0, g.h - 1.001)
  val x0 = floor(cx).toInt()
  val y0 = floor(cy).toInt()
  val fx = cx - x0
  val fy = cy - y0
  val a = g.at(x0, y0) * (1 - fx) + g.at(x0 + 1, y0) * fx
  val b = g.at(x0, y0 + 1) * (1 - fx) + g.at(x0 + 1, y0 + 1) * fx
  return a * (1 - fy) + b * fy
}

private fun latoMigliore(g: Grigio, p0x: Double, p0y: Double, p1x: Double, p1y: Double, cx: Double, cy: Double, banda: Int): DoubleArray? {
  val lung = hypot(p1x - p0x, p1y - p0y)
  val dx = (p1x - p0x) / lung
  val dy = (p1y - p0y) / lung
  var nx = -dy
  var ny = dx
  if (nx * ((p0x + p1x) / 2 - cx) + ny * ((p0y + p1y) / 2 - cy) < 0) {
    nx = -nx
    ny = -ny
  }
  val n = 2 * banda + 1
  val prof = Array(CAMPIONI) { k ->
    val t = 0.1 + 0.8 * k / (CAMPIONI - 1)
    val bx = p0x + t * lung * dx
    val by = p0y + t * lung * dy
    DoubleArray(n) { j -> campiona(g, bx + (j - banda) * nx, by + (j - banda) * ny) }
  }
  var fuori = 0.0
  var dentro = 0.0
  for (r in prof) {
    for (j in banda + 1 until n) fuori += r[j]
    for (j in 0 until banda) dentro += r[j]
  }
  val verso = if (fuori > dentro) 1.0 else -1.0
  val gr = Array(CAMPIONI) { k ->
    DoubleArray(n) { j -> if (j == 0 || j == n - 1) 0.0 else min((prof[k][j + 1] - prof[k][j - 1]) / 2 * verso, TAGLIO) }
  }
  var migliore = Double.NEGATIVE_INFINITY
  var bi = 0
  var bj = 0
  for (i in 0 until n) for (j in 0 until n) {
    val si = (i - banda).toDouble()
    val sj = (j - banda).toDouble()
    var somma = 0.0
    for (k in 0 until CAMPIONI) {
      val off = si + (sj - si) * (k.toDouble() / (CAMPIONI - 1))
      somma += gr[k][Math.rint(off + banda).toInt()]
    }
    val punteggio = somma / CAMPIONI - PENALITA * (abs(si) + abs(sj)) / (2 * banda)
    if (punteggio > migliore) {
      migliore = punteggio
      bi = i
      bj = j
    }
  }
  if (migliore < PUNTEGGIO_MIN) return null
  val ax = p0x + dx * 0.1 * lung + nx * (bi - banda)
  val ay = p0y + dy * 0.1 * lung + ny * (bi - banda)
  val bx = p0x + dx * 0.9 * lung + nx * (bj - banda)
  val by = p0y + dy * 0.9 * lung + ny * (bj - banda)
  val l = hypot(bx - ax, by - ay)
  return doubleArrayOf(ax, ay, (bx - ax) / l, (by - ay) / l)
}

private fun intersezione(r1: DoubleArray, r2: DoubleArray): DoubleArray? {
  val det = -r1[2] * r2[3] + r2[2] * r1[3]
  if (abs(det) < 1e-6) return null
  val rx = r2[0] - r1[0]
  val ry = r2[1] - r1[1]
  val a = (-rx * r2[3] + r2[2] * ry) / det
  return doubleArrayOf(r1[0] + a * r1[2], r1[1] + a * r1[3])
}

private fun convesso(q: DoubleArray): Boolean {
  val z = DoubleArray(4) { i ->
    val a = (i + 1) % 4
    val b = (i + 2) % 4
    (q[2 * a] - q[2 * i]) * (q[2 * b + 1] - q[2 * a + 1]) - (q[2 * a + 1] - q[2 * i + 1]) * (q[2 * b] - q[2 * a])
  }
  return z.all { it > 0 } || z.all { it < 0 }
}

internal fun rifinitura(c: Cache, quad: DoubleArray): DoubleArray {
  val diag = hypot(c.fw.toDouble(), c.fh.toDouble())
  val originale = quad.copyOf()
  var q = quad.copyOf()
  for ((lato, frazione) in PASSATE) {
    val s = lato.toDouble() / max(c.fw, c.fh)
    val g = grigio(c, lato)
    val qs = DoubleArray(8) { q[it] * s }
    val banda = max(4, Math.rint(frazione * hypot(g.w.toDouble(), g.h.toDouble())).toInt())
    val cx = (qs[0] + qs[2] + qs[4] + qs[6]) / 4
    val cy = (qs[1] + qs[3] + qs[5] + qs[7]) / 4
    val rette = Array(4) { i ->
      val j = (i + 1) % 4
      latoMigliore(g, qs[2 * i], qs[2 * i + 1], qs[2 * j], qs[2 * j + 1], cx, cy, banda)
    }
    val nuovo = qs.copyOf()
    for (i in 0 until 4) {
      val a = rette[(i + 3) % 4]
      val b = rette[i]
      if (a != null && b != null) intersezione(a, b)?.let {
        nuovo[2 * i] = it[0]
        nuovo[2 * i + 1] = it[1]
      }
    }
    for (k in 0 until 8) nuovo[k] /= s
    for (i in 0 until 4) {
      if (hypot(nuovo[2 * i] - originale[2 * i], nuovo[2 * i + 1] - originale[2 * i + 1]) > SPOSTAMENTO_MAX * diag) {
        nuovo[2 * i] = q[2 * i]
        nuovo[2 * i + 1] = q[2 * i + 1]
      }
    }
    if (convesso(nuovo)) q = nuovo
  }
  return q
}
