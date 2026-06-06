// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import Foundation
import Capacitor

@objc(ElectrumTcpPlugin)
public class ElectrumTcpPlugin: CAPPlugin {
    private var connections = [String: TcpConnection]()

    @objc func connect(_ call: CAPPluginCall) {
        guard let id = call.getString("id"),
              let host = call.getString("host"),
              let port = call.getInt("port") else {
            call.reject("Missing id, host or port")
            return
        }
        let tls = call.getBool("tls") ?? true

        if let existing = connections[id] {
            existing.close()
            connections.removeValue(forKey: id)
        }

        let conn = TcpConnection(plugin: self, id: id, host: host, port: port, tls: tls) { error in
            if let error = error {
                call.reject(error.localizedDescription)
            } else {
                call.resolve()
            }
        }
        connections[id] = conn
    }

    @objc func send(_ call: CAPPluginCall) {
        guard let id = call.getString("id"),
              let data = call.getString("data") else {
            call.reject("Missing id or data")
            return
        }

        guard let conn = connections[id] else {
            call.reject("No connection for id: \(id)")
            return
        }

        do {
            let bytes = try conn.send(data)
            call.resolve(["bytesSent": bytes])
        } catch let error {
            call.reject(error.localizedDescription, nil, error)
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.reject("Missing id")
            return
        }

        if let conn = connections[id] {
            conn.close()
            connections.removeValue(forKey: id)
        }
        call.resolve()
    }

    @objc func closeAll(_ call: CAPPluginCall) {
        for (_, conn) in connections {
            conn.close()
        }
        connections.removeAll()
        call.resolve()
    }

    public func destroy() {
        for (_, conn) in connections {
            conn.close()
        }
        connections.removeAll()
    }
}
