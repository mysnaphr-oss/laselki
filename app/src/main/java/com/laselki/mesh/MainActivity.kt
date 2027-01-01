package com.laselki.mesh

import android.Manifest.permission.*
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.net.Uri
import android.util.Base64
import android.media.*
import android.widget.Toast
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothSocket
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.concurrent.thread
import android.widget.EditText
import androidx.core.content.FileProvider
import java.io.File
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.*
import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.webkit.*
import androidx.webkit.WebViewAssetLoader
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.*
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID

class MainActivity : Activity() {
    private val service = "com.laselki.mesh"
    private val me = UUID.randomUUID().toString()
    private val nearby by lazy { Nearby.getConnectionsClient(this) }
    private val strategy = Strategy.P2P_CLUSTER
    private val peers = mutableSetOf<String>()
    private val seen = mutableSetOf<String>()
    private val stored = ArrayDeque<ByteArray>()      // آخر الرسائل، تتبعت لأي حد يتصل بعدين
    private val parts = mutableMapOf<String, Array<ByteArray?>>()
    private lateinit var web: WebView
    private var key: SecretKeySpec? = null
    private var chooser: ValueCallback<Array<Uri>>? = null

    private fun prefs() = getSharedPreferences("mesh", MODE_PRIVATE)
    private fun setKey(pass: String) {
        val spec = PBEKeySpec(pass.toCharArray(), "laselki-mesh-v1".toByteArray(), 120000, 256)
        key = SecretKeySpec(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded, "AES")
        val code = MessageDigest.getInstance("SHA-256").digest(key!!.encoded).take(3).joinToString("") { "%02X".format(it) }
        Toast.makeText(this, "رمز المجموعة: $code", Toast.LENGTH_LONG).show()
    }
    private val pcs = ConcurrentHashMap<String, BluetoothSocket>()   // أجهزة ويندوز المقترنة
    private val writer = Executors.newSingleThreadExecutor()
    private var pcStarted = false
    private val names = ConcurrentHashMap<String, String>()
    private var callWith: String? = null
    @Volatile private var talking = false
    private var dialog: AlertDialog? = null
    private var track: AudioTrack? = null
    private val player = Executors.newSingleThreadExecutor()

    private fun say(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
    private fun myName() = try { JSONObject(JSONObject(load()).getString("itt_session_v9")).getString("name") } catch (e: Exception) { "جهاز" }

    private var warned = false
    @JavascriptInterface fun count(): Int = peers.size + pcs.size
    @JavascriptInterface fun load(): String = prefs().getString("backup", "{}")!!
    @JavascriptInterface fun save(json: String) { prefs().edit().putString("backup", json).apply() }

    private fun signal(id: String, code: Int) { nearby.sendPayload(id, Payload.fromBytes(byteArrayOf(code.toByte()))) }
    private fun box(title: String, no: String, onNo: () -> Unit, yes: String? = null, onYes: () -> Unit = {}) {
        dialog?.dismiss()
        val b = AlertDialog.Builder(this).setTitle(title).setCancelable(false).setNegativeButton(no) { _, _ -> onNo() }
        if (yes != null) b.setPositiveButton(yes) { _, _ -> onYes() }
        dialog = b.show()
    }

    @JavascriptInterface
    fun call() = runOnUiThread {
        val ids = peers.toList()
        if (BluetoothAdapter.getDefaultAdapter()?.isEnabled != true) startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), 2)
        else if (ids.isEmpty()) say("مفيش حد متصل. افتح التطبيق على الموبايل التاني وشغّل البلوتوث والموقع")
        else AlertDialog.Builder(this).setTitle("اتصل بمين؟")
            .setItems(ids.map { names[it] ?: "جهاز" }.toTypedArray()) { _, i ->
                callWith = ids[i]; signal(ids[i], 2)
                box("بيرن على ${names[ids[i]]}...", "إلغاء", { endCall(true) })
            }.show()
    }

    private fun audio(from: String, b: ByteArray) {
        when (b[0].toInt()) {
            1 -> if (talking && from == callWith) { val t = track; player.execute { try { t?.write(b, 1, b.size - 1) } catch (e: Exception) {} } }
            2 -> if (callWith != null) signal(from, 4) else {
                callWith = from
                box("📞 مكالمة من ${names[from]}", "رفض", { endCall(true) }, "رد") { signal(from, 3); startTalk(from) }
            }
            3 -> if (from == callWith) startTalk(from)
            4 -> if (from == callWith) endCall(false)
        }
    }

    @SuppressLint("MissingPermission")
    private fun startTalk(id: String) {
        talking = true
        val am = getSystemService(AUDIO_SERVICE) as AudioManager
        am.mode = AudioManager.MODE_IN_COMMUNICATION
        am.isSpeakerphoneOn = false
        track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(8000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(8000).build().also { it.play() }
        box("مكالمة مع ${names[id]}", "إنهاء", { endCall(true) })
        thread {
            try {
                val rec = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, 8000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, 8000)
                val buf = ByteArray(1600)
                android.media.audiofx.AcousticEchoCanceler.create(rec.audioSessionId)?.enabled = true
                rec.startRecording()
                while (talking) {
                    val n = rec.read(buf, 0, buf.size)
                    if (n > 0) nearby.sendPayload(id, Payload.fromBytes(byteArrayOf(1) + buf.copyOf(n)))
                }
                rec.release()
            } catch (e: Exception) { runOnUiThread { say("الميكروفون مش شغال"); endCall(true) } }
        }
    }

    private fun endCall(tell: Boolean) {
        talking = false
        val id = callWith ?: return
        callWith = null
        if (tell) signal(id, 4)
        dialog?.dismiss()
        val t = track; track = null
        player.execute { t?.release() }
        (getSystemService(AUDIO_SERVICE) as AudioManager).mode = AudioManager.MODE_NORMAL
    }

    private fun write(s: BluetoothSocket, b: ByteArray) = writer.execute {
        try { s.outputStream.write(b + 10) } catch (e: Exception) { try { s.close() } catch (x: Exception) {} }
    }

    @SuppressLint("MissingPermission")
    private fun connectPcs() {
        if (pcStarted) return
        pcStarted = true
        val bonded = try { BluetoothAdapter.getDefaultAdapter()?.bondedDevices } catch (e: SecurityException) { null }
        bonded?.filter { it.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.COMPUTER }?.forEach { pc ->
            thread(isDaemon = true) {
                while (!isDestroyed) {
                    try {
                        pc.createRfcommSocketToServiceRecord(UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")).use { s ->
                            s.connect(); pcs[pc.address] = s
                            runOnUiThread { stored.forEach { write(s, it) } }
                            s.inputStream.bufferedReader().forEachLine { line ->
                                runOnUiThread { try { receive(JSONObject(line), "") } catch (e: Exception) {} }
                            }
                        }
                    } catch (e: Exception) {}
                    pcs.remove(pc.address)
                    Thread.sleep(5000)
                }
            }
        }
    }

    private fun askKey(then: () -> Unit) {
        val input = EditText(this)
        AlertDialog.Builder(this).setTitle("كلمة سر التشفير")
            .setMessage("لازم تكون نفسها عند كل مجموعتك (8 حروف على الأقل)")
            .setView(input).setCancelable(false)
            .setPositiveButton("حفظ") { _, _ ->
                val pass = input.text.toString()
                if (pass.length < 8) askKey(then) else { prefs().edit().putString("pass", pass).apply(); setKey(pass); then() }
            }.show()
    }
    private fun seal(text: String): String {
        val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv)) }
        return Base64.encodeToString(iv + c.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }
    private fun open(sealed: String): String? = try {
        val b = Base64.decode(sealed, Base64.NO_WRAP)
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, b, 0, 12)) }
        String(c.doFinal(b, 12, b.size - 12))
    } catch (e: Exception) { null }

    @JavascriptInterface
    fun download(data: String, name: String) = runOnUiThread {
        try {
            val bytes = Base64.decode(data.substringAfter("base64,"), Base64.DEFAULT)
            val mime = data.substringAfter("data:").substringBefore(";")
            if (Build.VERSION.SDK_INT >= 29) {
                val values = android.content.ContentValues().apply { put("_display_name", name); put("mime_type", mime) }
                val uri = contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
                contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
                say("اتحفظ في التنزيلات")
            } else {
                val f = File(cacheDir, name).apply { writeBytes(bytes) }
                val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
                startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "حفظ"))
            }
        } catch (e: Exception) { say("مقدرتش أحفظ الملف") }
    }

    @JavascriptInterface
    fun changeKey() = runOnUiThread { askKey {} }

    @JavascriptInterface
    fun shareApp() = runOnUiThread {
        val apk = File(cacheDir, "laselki.apk")
        File(applicationInfo.sourceDir).copyTo(apk, overwrite = true)
        val uri = FileProvider.getUriForFile(this, "$packageName.files", apk)
        val send = Intent(Intent.ACTION_SEND).setType("application/vnd.android.package-archive")
            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivity(Intent.createChooser(send, "ابعت التطبيق"))
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this)
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.addJavascriptInterface(this, "Native")
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/") { path ->
                if (path != "index.html") null else {
                    val bus = "<head><script>try{var b=JSON.parse(Native.load());for(var k in b)if(localStorage.getItem(k)===null)localStorage.setItem(k,b[k])}catch(e){}</script><script>window.MeshBus={onmessage:null,postMessage:function(d){Native.send(JSON.stringify(d))}};</script>"
                    val html = assets.open(path).bufferedReader().readText()
                        .replaceFirst("<head>", bus)
                        .replace("new BroadcastChannel(\"ittisal_laselki_v9\")", "window.MeshBus")
                        .replace("\$(\"sendBtn\").onclick", "setInterval(function(){var c=0;for(var k in uData.msgs){var n=uData.msgs[k].filter(function(m){return !(String(m.audio).indexOf('data:image')===0&&Date.now()-Number(String(m.id).split('_')[1])>7200000)});if(n.length!==uData.msgs[k].length){uData.msgs[k]=n;c=1}}if(c&&me){saveUserData(uData);renderMsgs()}},30000);window.appEval=function(c){return eval(c)};window.sendImage=function(u){sendPacket({text:u.indexOf('data:audio')===0?'🎙️ رسالة صوتية':'📷 صورة',audio:u})};\$(\"sendBtn\").onclick")
                        .replace("</body>", "<script>" + assets.open("extra.js").bufferedReader().readText() + "</script></body>")
                    WebResourceResponse("text/html", "utf-8", html.byteInputStream())
                }
            }.build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = loader.shouldInterceptRequest(r.url)
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) = r.grant(r.resources)
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null); chooser = cb
                startActivityForResult(p.createIntent(), 3); return true
            }
        }
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html")

        val wanted = mutableListOf(RECORD_AUDIO, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 31) wanted += listOf(BLUETOOTH_SCAN, BLUETOOTH_ADVERTISE, BLUETOOTH_CONNECT)
        if (Build.VERSION.SDK_INT >= 33) wanted += NEARBY_WIFI_DEVICES
        requestPermissions(wanted.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(code: Int, p: Array<out String>, r: IntArray) {
        if (r.any { it != android.content.pm.PackageManager.PERMISSION_GRANTED }) {
            AlertDialog.Builder(this).setTitle("لازم توافق على كل الأذونات")
                .setMessage("من غيرها البلوتوث والميكروفون مش هيشتغلوا. افتح الأذونات واسمح بالكل، وبعدين افتح التطبيق تاني.")
                .setPositiveButton("فتح الأذونات") { _, _ ->
                    startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))); finish()
                }.show()
            return
        }
        val lm = getSystemService(LOCATION_SERVICE) as android.location.LocationManager
        if (!lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) && !lm.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER))
            say("شغّل الموقع (GPS) علشان الأجهزة تلاقي بعضها")
        startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), 2)
    }

    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == 3) { chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); chooser = null; return }
        val pass = prefs().getString("pass", null)
        if (pass == null) askKey { startMesh() } else { setKey(pass); startMesh() }
    }

    private fun startMesh() {
        connectPcs()
        nearby.startAdvertising("$me|${myName()}", service, connection, AdvertisingOptions.Builder().setStrategy(strategy).build())
            .addOnFailureListener { say("البحث مش شغال: شغّل البلوتوث والموقع ووافق على الأذونات") }
        nearby.startDiscovery(service, discovery, DiscoveryOptions.Builder().setStrategy(strategy).build())
    }

    private val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(id: String, info: DiscoveredEndpointInfo) {
            // طرف واحد بس هو اللي يطلب الاتصال
            if (me < info.endpointName.substringBefore("|")) nearby.requestConnection("$me|${myName()}", id, connection)
        }
        override fun onEndpointLost(id: String) {}
    }

    private val connection = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(id: String, info: ConnectionInfo) { names[id] = info.endpointName.substringAfter("|"); nearby.acceptConnection(id, payloads) }
        override fun onConnectionResult(id: String, result: ConnectionResolution) {
            if (result.status.isSuccess) { peers.add(id); say("اتصلت بـ ${names[id]}"); stored.forEach { transmit(it, listOf(id)) } }
        }
        override fun onDisconnected(id: String) { peers.remove(id); if (id == callWith) endCall(false) }
    }

    // الرسالة الكبيرة (الصوت) بتتقسم أجزاء: المعرف;رقم الجزء;العدد
    private fun transmit(bytes: ByteArray, to: Collection<String>) {
        if (to.isEmpty()) return
        val id = UUID.randomUUID().toString()
        val size = 30000
        val total = (bytes.size + size - 1) / size
        for (i in 0 until total) {
            val chunk = "$id;$i;$total\n".toByteArray() + bytes.copyOfRange(i * size, minOf(bytes.size, (i + 1) * size))
            nearby.sendPayload(to.toList(), Payload.fromBytes(chunk))
        }
    }

    private val payloads = object : PayloadCallback() {
        override fun onPayloadReceived(from: String, payload: Payload) {
            val b = payload.asBytes() ?: return
            if (b.isNotEmpty() && b[0].toInt() in 1..4) { audio(from, b); return }
            val cut = b.indexOf('\n'.code.toByte())
            val (id, i, n) = String(b, 0, cut).split(";")
            val list = parts.getOrPut(id) { arrayOfNulls(n.toInt()) }
            list[i.toInt()] = b.copyOfRange(cut + 1, b.size)
            if (list.any { it == null }) return
            parts.remove(id)
            val out = ByteArrayOutputStream()
            list.forEach { out.write(it!!) }
            receive(JSONObject(out.toString("UTF-8")), from)
        }
        override fun onPayloadTransferUpdate(id: String, update: PayloadTransferUpdate) {}
    }

    private fun receive(packet: JSONObject, from: String) {
        if (!seen.add(packet.getString("id"))) return
        val data = open(packet.getString("enc"))      // اللي معندوش كلمة السر بيمرر بس من غير ما يقرا
        if (data == null && !warned) { warned = true; say("وصلت رسالة بس كلمة سر التشفير مختلفة") }
        if (data != null) web.evaluateJavascript("window.MeshBus.onmessage&&window.MeshBus.onmessage({data:$data})", null)
        val ttl = packet.getInt("ttl") - 1
        if (ttl > 0) forward(packet.put("ttl", ttl), peers - from)   // مرّرها للي بعدك
    }

    private fun forward(packet: JSONObject, to: Collection<String>) {
        val bytes = packet.toString().toByteArray()
        // المسح: نشيل الرسالة نفسها من المخزن المؤقت
        if (packet.optString("kind") == "del") stored.removeAll { String(it).contains("\"mid\":\"${packet.optString("mid")}\"") }
        if (packet.optString("kind") == "msg" || packet.optString("kind") == "del") {
            stored.addLast(bytes); if (stored.size > 30) stored.removeFirst()
        }
        transmit(bytes, to)
        pcs.values.forEach { write(it, bytes) }
    }

    @JavascriptInterface
    fun send(json: String) = runOnUiThread {
        if (key == null) return@runOnUiThread
        val packet = JSONObject().put("id", UUID.randomUUID().toString()).put("ttl", if (JSONObject(json).optString("kind") == "live") 5 else 50)
            .put("kind", if (json.contains("data:audio")) "voice" else JSONObject(json).optString("kind")).put("enc", seal(json)).put("mid", JSONObject(json).optJSONObject("packet")?.optString("id") ?: JSONObject(json).optString("id"))
        seen.add(packet.getString("id"))
        forward(packet, peers)
    }

    override fun onDestroy() { nearby.stopAllEndpoints(); nearby.stopAdvertising(); nearby.stopDiscovery(); super.onDestroy() }
}
