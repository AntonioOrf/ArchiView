package expo.modules.nativo

import android.app.NotificationManager
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.util.Log
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class NativoModule : Module() {
  private fun percorso(uri: String): String =
    Uri.parse(uri).path ?: throw CodedException("ERR_SORGENTE", "percorso non valido: $uri", null)

  override fun definition() = ModuleDefinition {
    Name("Nativo")

    Function("avviaInvio") { titolo: String, testo: String, canaleInvio: String, canaleEsito: String ->
      val ctx = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      Notifiche.canali(ctx, canaleInvio, canaleEsito)
      ctx.getSystemService(NotificationManager::class.java)?.cancel(Notifiche.ID_ESITO)
      InvioService.preparaAvvio()
      val i = Intent(ctx, InvioService::class.java).putExtra("titolo", titolo).putExtra("testo", testo)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
      } catch (e: Exception) {
        Log.w("Nativo", "servizio d'invio non avviato", e)
        ctx.getSystemService(NotificationManager::class.java)?.notify(Notifiche.ID_INVIO, Notifiche.avanzamento(ctx, titolo, testo, 0, 0))
      }
      Unit
    }

    Function("aggiornaInvio") { titolo: String, testo: String, fatte: Int, totali: Int ->
      val ctx = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      ctx.getSystemService(NotificationManager::class.java)?.notify(Notifiche.ID_INVIO, Notifiche.avanzamento(ctx, titolo, testo, fatte, totali))
      Unit
    }

    Function("fermaInvio") { titolo: String?, testo: String?, ok: Boolean ->
      val ctx = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      InvioService.ferma()
      ctx.getSystemService(NotificationManager::class.java)?.let { nm ->
        nm.cancel(Notifiche.ID_INVIO)
        if (titolo != null) nm.notify(Notifiche.ID_ESITO, Notifiche.esito(ctx, titolo, testo ?: "", ok))
      }
      Unit
    }

    AsyncFunction("impronta") { uri: String ->
      val f = File(percorso(uri))
      val md = MessageDigest.getInstance("SHA-256")
      FileInputStream(f).use { s ->
        val buf = ByteArray(1 shl 16)
        while (true) {
          val n = s.read(buf)
          if (n < 0) break
          md.update(buf, 0, n)
        }
      }
      mapOf("sha256" to md.digest().joinToString("") { "%02x".format(it) }, "byte" to f.length().toDouble())
    }

    AsyncFunction("riduci") { sorgente: String, box: List<Double>? ->
      if (box != null && box.size != 4) throw CodedException("ERR_BOX", "servono 4 coordinate", null)
      val b = box ?: listOf(0.0, 0.0, 1.0, 1.0)
      conFoto(percorso(sorgente), sorgente) { c ->
        val x0 = Math.rint(b[0] * c.fw).toInt().coerceIn(0, c.fw)
        val x1 = Math.rint(b[2] * c.fw).toInt().coerceIn(0, c.fw)
        val y0 = Math.rint(b[1] * c.fh).toInt().coerceIn(0, c.fh)
        val y1 = Math.rint(b[3] * c.fh).toInt().coerceIn(0, c.fh)
        if (x1 <= x0 || y1 <= y0) throw CodedException("ERR_BOX", "ritaglio vuoto", null)
        val kx = c.w.toDouble() / c.fw
        val ky = c.h.toDouble() / c.fh
        val ix0 = floor(x0 * kx).toInt()
        val iy0 = floor(y0 * ky).toInt()
        val ix1 = min(c.w, ceil(x1 * kx).toInt())
        val iy1 = min(c.h, ceil(y1 * ky).toInt())
        val pixel = ridimensiona(regioneRGB(c, ix0, iy0, ix1, iy1), ix1 - ix0, iy1 - iy0, 3, x0 * kx - ix0, y0 * ky - iy0, x1 * kx - ix0, y1 * ky - iy0, 224, 224)
        mapOf("pixel" to pixel, "larghezza" to c.fw, "altezza" to c.fh)
      }
    }

    AsyncFunction("rifinisci") { sorgente: String, angoli: List<Double> ->
      if (angoli.size != 8) throw CodedException("ERR_ANGOLI", "servono 8 coordinate", null)
      conFoto(percorso(sorgente), sorgente) { c ->
        val quad = DoubleArray(8) { angoli[it] * if (it % 2 == 0) c.fw else c.fh }
        val r = rifinitura(c, quad)
        List(8) { r[it] / if (it % 2 == 0) c.fw else c.fh }
      }
    }

    AsyncFunction("filtra") { sorgente: String, filtro: String, dest: String, qualita: Int ->
      filtraFile(percorso(sorgente), filtro, percorso(dest), qualita)
    }

    Function("libera") { libera() }

    AsyncFunction("miniatura") { sorgente: String, dest: String, lato: Int ->
      val file = percorso(sorgente)
      val uscita = File(percorso(dest))
      val dim = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file, dim)
      if (dim.outWidth <= 0 || dim.outHeight <= 0) throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
      val lungo = max(dim.outWidth, dim.outHeight)
      var campione = 1
      while (lungo / (campione * 2) >= lato) campione *= 2
      val letta = BitmapFactory.decodeFile(file, BitmapFactory.Options().apply { inSampleSize = campione })
        ?: throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
      val m = Matrix()
      val k = lato.toFloat() / max(letta.width, letta.height)
      if (k < 1f) m.postScale(k, k)
      m.postRotate(gradiExif(file).toFloat())
      val bmp = try {
        Bitmap.createBitmap(letta, 0, 0, letta.width, letta.height, m, true)
      } finally {
        letta.recycle()
      }
      try {
        val tmp = File(uscita.path + ".tmp")
        FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, 80, it) }
        if (!tmp.renameTo(uscita)) {
          tmp.delete()
          throw CodedException("ERR_SCRITTURA", "miniatura non salvata: $dest", null)
        }
      } finally {
        bmp.recycle()
      }
    }

    AsyncFunction("raddrizza") { sorgente: String, angoli: List<Double>, latoMassimo: Int, qualita: Int ->
      if (angoli.size != 8) throw CodedException("ERR_ANGOLI", "servono 8 coordinate", null)
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      libera()
      val file = percorso(sorgente)
      val gradi = gradiExif(file)
      val dim = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file, dim)
      val rw = dim.outWidth
      val rh = dim.outHeight
      if (rw <= 0 || rh <= 0) throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
      val w = (if (gradi % 180 == 0) rw else rh).toFloat()
      val h = (if (gradi % 180 == 0) rh else rw).toFloat()
      val m = Matrix()
      m.setRotate(gradi.toFloat())
      when (gradi) {
        90 -> m.postTranslate(rh.toFloat(), 0f)
        180 -> m.postTranslate(rw.toFloat(), rh.toFloat())
        270 -> m.postTranslate(0f, rw.toFloat())
      }
      val p = FloatArray(8) { i -> (angoli[i] * if (i % 2 == 0) w else h).toFloat() }
      val inversa = Matrix()
      m.invert(inversa)
      val q = p.copyOf()
      inversa.mapPoints(q)
      val xs = floatArrayOf(q[0], q[2], q[4], q[6])
      val ys = floatArrayOf(q[1], q[3], q[5], q[7])
      val zona = Rect(
        max(0, floor(xs.min()).toInt() - 2), max(0, floor(ys.min()).toInt() - 2),
        min(rw, ceil(xs.max()).toInt() + 2), min(rh, ceil(ys.max()).toInt() + 2)
      )
      if (zona.width() <= 0 || zona.height() <= 0) throw CodedException("ERR_ANGOLI", "angoli fuori dall'immagine", null)
      @Suppress("DEPRECATION")
      val decoder = BitmapRegionDecoder.newInstance(file, false) ?: throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
      val bmp = try {
        decoder.decodeRegion(zona, null) ?: throw CodedException("ERR_SORGENTE", "immagine illeggibile: $sorgente", null)
      } finally {
        decoder.recycle()
      }
      m.preTranslate(zona.left.toFloat(), zona.top.toFloat())
      try {
        fun lato(a: Int, b: Int) = hypot(p[2 * a] - p[2 * b], p[2 * a + 1] - p[2 * b + 1])
        val lw = (lato(0, 1) + lato(3, 2)) / 2
        val lh = (lato(0, 3) + lato(1, 2)) / 2
        val k = min(1f, latoMassimo / max(max(lw, lh), 1f))
        val ow = max(1, (lw * k).roundToInt())
        val oh = max(1, (lh * k).roundToInt())

        val prospettiva = Matrix()
        val rettangolo = floatArrayOf(0f, 0f, ow.toFloat(), 0f, ow.toFloat(), oh.toFloat(), 0f, oh.toFloat())
        if (!prospettiva.setPolyToPoly(p, 0, rettangolo, 0, 4)) throw CodedException("ERR_ANGOLI", "quadrilatero degenere", null)
        m.postConcat(prospettiva)

        val out = Bitmap.createBitmap(ow, oh, Bitmap.Config.ARGB_8888)
        try {
          Canvas(out).drawBitmap(bmp, m, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
          val dest = File(context.cacheDir, "raddrizzata-${System.nanoTime()}.jpg")
          FileOutputStream(dest).use { out.compress(Bitmap.CompressFormat.JPEG, qualita, it) }
          mapOf("uri" to Uri.fromFile(dest).toString(), "width" to ow, "height" to oh)
        } finally {
          out.recycle()
        }
      } finally {
        bmp.recycle()
      }
    }
  }
}
