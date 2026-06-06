// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// Type declarations for ecpair-wrapper.js
import { TinySecp256k1Interface } from 'ecpair';

export interface ECPairFactoryType {
  (ecc: TinySecp256k1Interface): any;
}

export const ECPairFactory: ECPairFactoryType;
