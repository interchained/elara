// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { WebPlugin } from '@capacitor/core';
import type { ElectrumTcpPlugin, ConnectOptions, SendOptions, CloseOptions } from './definitions';

export class ElectrumTcpWeb extends WebPlugin implements ElectrumTcpPlugin {
  async connect(_options: ConnectOptions): Promise<void> {
    throw this.unimplemented('ElectrumTcpWeb: TCP is not supported on web');
  }
  async send(_options: SendOptions): Promise<{ bytesSent: number }> {
    throw this.unimplemented('ElectrumTcpWeb: TCP is not supported on web');
  }
  async close(_options: CloseOptions): Promise<void> {
    return;
  }
  async closeAll(): Promise<void> {
    return;
  }
}
