// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import Foundation
import Capacitor
import Network

class TcpConnection {
    private let plugin: CAPPlugin
    private let id: String
    private var connection: NWConnection?
    private var connectCallback: ((Error?) -> Void)?

    init(plugin: CAPPlugin, id: String, host: String, port: Int, tls: Bool, onConnect: @escaping (Error?) -> Void) {
        self.plugin = plugin
        self.id = id
        self.connectCallback = onConnect

        let endpoint = NWEndpoint.hostPort(
            host: NWEndpoint.Host(host),
            port: NWEndpoint.Port(rawValue: UInt16(port))!
        )

        let parameters: NWParameters
        if tls {
            let tlsOptions = NWProtocolTLS.Options()
            sec_protocol_options_set_verify_block(
                tlsOptions.securityProtocolOptions,
                { _, _, completionHandler in
                    completionHandler(true)
                },
                DispatchQueue.global()
            )
            parameters = NWParameters(tls: tlsOptions)
        } else {
            parameters = NWParameters.tcp
        }

        connection = NWConnection(to: endpoint, using: parameters)
        start()
    }

    private func start() {
        guard let connection = connection else { return }

        connection.stateUpdateHandler = { [weak self] state in
            guard let self = self else { return }
            switch state {
            case .ready:
                let cb = self.connectCallback
                self.connectCallback = nil
                cb?(nil)
                self.receive()
            case .failed(let error):
                if let cb = self.connectCallback {
                    self.connectCallback = nil
                    cb(error)
                } else {
                    var obj = JSObject()
                    obj["id"] = self.id
                    obj["message"] = error.localizedDescription
                    self.plugin.notifyListeners("error", data: obj)
                }
            case .cancelled:
                var obj = JSObject()
                obj["id"] = self.id
                self.plugin.notifyListeners("close", data: obj)
            default:
                break
            }
        }

        connection.start(queue: DispatchQueue.global(qos: .userInitiated))
    }

    private func receive() {
        connection?.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else { return }

            if let data = data, !data.isEmpty {
                if let str = String(data: data, encoding: .utf8) {
                    for line in str.split(separator: "\n") {
                        var obj = JSObject()
                        obj["id"] = self.id
                        obj["data"] = String(line)
                        self.plugin.notifyListeners("data", data: obj)
                    }
                }
            }

            if let error = error {
                var obj = JSObject()
                obj["id"] = self.id
                obj["message"] = error.localizedDescription
                self.plugin.notifyListeners("error", data: obj)
                return
            }

            if isComplete {
                self.close()
                return
            }

            self.receive()
        }
    }

    func send(_ data: String) throws -> Int {
        guard let connection = connection else {
            throw NSError(domain: "ElectrumTcp", code: -1,
                          userInfo: [NSLocalizedDescriptionKey: "Not connected"])
        }
        guard let bytes = data.data(using: .utf8) else {
            throw NSError(domain: "ElectrumTcp", code: -2,
                          userInfo: [NSLocalizedDescriptionKey: "Encoding failed"])
        }
        connection.send(content: bytes, completion: .idempotent)
        return bytes.count
    }

    func close() {
        connection?.cancel()
        connection = nil

        var obj = JSObject()
        obj["id"] = id
        plugin.notifyListeners("close", data: obj)
    }
}
