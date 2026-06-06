// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
package com.elara.electrumtcp

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.JSObject
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.concurrent.ConcurrentHashMap

@CapacitorPlugin(name = "ElectrumTcp")
class ElectrumTcpPlugin : Plugin() {

    private val connections = ConcurrentHashMap<String, TcpConnection>()

    // ⭐ PUBLIC WRAPPER (Capacitor 6 requires this)
    fun emit(event: String, data: JSObject) {
        notifyListeners(event, data)
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val id = call.getString("id")
        val host = call.getString("host")
        val port = call.getInt("port")
        val useTls = call.getBoolean("tls") ?: true

        if (id.isNullOrBlank() || host.isNullOrBlank() || port == null) {
            call.reject("Missing id, host or port")
            return
        }

        try {
            connections[id]?.close()

            val conn = TcpConnection(
                plugin = this,
                id = id,
                host = host,
                port = port,
                useTls = useTls
            )

            connections[id] = conn
            call.resolve()
        } catch (e: Exception) {
            call.reject(e.message, e)
        }
    }

    @PluginMethod
    fun send(call: PluginCall) {
        val id = call.getString("id")
        val data = call.getString("data") ?: ""

        if (id.isNullOrBlank()) {
            call.reject("Missing id")
            return
        }

        val conn = connections[id]
        if (conn == null) {
            call.reject("No connection for id: $id")
            return
        }

        try {
            val bytes = conn.send(data)
            val ret = JSObject()
            ret.put("bytesSent", bytes)
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject(e.message, e)
        }
    }

    @PluginMethod
    fun close(call: PluginCall) {
        val id = call.getString("id")

        if (id.isNullOrBlank()) {
            call.reject("Missing id")
            return
        }

        connections[id]?.close()
        connections.remove(id)
        call.resolve()
    }

    @PluginMethod
    fun closeAll(call: PluginCall) {
        for (conn in connections.values) {
            conn.close()
        }
        connections.clear()
        call.resolve()
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        for (conn in connections.values) {
            conn.close()
        }
        connections.clear()
    }
}

