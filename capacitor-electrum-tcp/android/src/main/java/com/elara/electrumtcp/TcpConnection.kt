// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
package com.elara.electrumtcp

import com.getcapacitor.Plugin
import com.getcapacitor.JSObject
import java.io.*
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.*

class TcpConnection(
    private val plugin: ElectrumTcpPlugin,   // ⭐ IMPORTANT: use concrete plugin type
    private val id: String,
    host: String,
    port: Int,
    useTls: Boolean
) {
    private val socket: Socket
    private val writer: BufferedWriter
    private val running = AtomicBoolean(true)

    init {
        socket = if (useTls) {
            val sslContext = SSLContext.getInstance("TLS")
            val trustAll = arrayOf<TrustManager>(object : X509TrustManager {
                override fun checkClientTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
                override fun checkServerTrusted(chain: Array<java.security.cert.X509Certificate>, authType: String) {}
                override fun getAcceptedIssuers() = arrayOf<java.security.cert.X509Certificate>()
            })
            sslContext.init(null, trustAll, java.security.SecureRandom())
            (sslContext.socketFactory as SSLSocketFactory).createSocket() as SSLSocket
        } else {
            Socket()
        }

        socket.connect(InetSocketAddress(host, port), 8000)
        socket.tcpNoDelay = true

        writer = BufferedWriter(OutputStreamWriter(socket.getOutputStream(), Charsets.UTF_8))

        startReadLoop()
    }

    private fun startReadLoop() {
    Thread {
        try {
            val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
            var line: String? = null   // ⭐ FIXED

            while (running.get() && reader.readLine().also { line = it } != null) {
                line?.let {
                    val data = JSObject()
                    data.put("id", id)
                    data.put("data", it)

                    plugin.emit("data", data)
                }
            }
        } catch (e: Exception) {
            if (running.get()) {
                val error = JSObject()
                error.put("id", id)
                error.put("message", e.message ?: "Unknown error")

                plugin.emit("error", error)
            }
        } finally {
            close()
        }
    }.start()
}

    @Synchronized
    fun send(data: String): Int {
        writer.write(data)
        writer.flush()
        return data.toByteArray(Charsets.UTF_8).size
    }

    @Synchronized
    fun close() {
        if (!running.getAndSet(false)) return

        try { socket.close() } catch (_:Exception){}

        val closeObj = JSObject()
        closeObj.put("id", id)

        // ⭐ FIX: use emit()
        plugin.emit("close", closeObj)
    }
}

