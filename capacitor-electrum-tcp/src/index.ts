// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { registerPlugin } from '@capacitor/core';
import type { ElectrumTcpPlugin } from './definitions';

const ElectrumTcp = registerPlugin<ElectrumTcpPlugin>('ElectrumTcp', {
  web: () => import('./web').then(m => new m.ElectrumTcpWeb())
});

export * from './definitions';
export { ElectrumTcp };
