// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export interface ConnectOptions {
  id: string;          // logical connection id ("btc", "itc", etc.)
  host: string;
  port: number;
  tls?: boolean;       // default true
}

export interface SendOptions {
  id: string;
  data: string;        // JSON-RPC line(s), e.g. '{"id":1,...}\n'
}

export interface CloseOptions {
  id: string;
}

export interface ElectrumTcpPlugin {
  connect(options: ConnectOptions): Promise<void>;
  send(options: SendOptions): Promise<{ bytesSent: number }>;
  close(options: CloseOptions): Promise<void>;
  closeAll(): Promise<void>;
}
