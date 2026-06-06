// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
package com.elara.electrumtcp;

import com.getcapacitor.Plugin;
import java.util.ArrayList;
import java.util.List;

public class ElectrumTcpPluginLoader {
    public static List<Class<? extends Plugin>> getPlugins() {
        List<Class<? extends Plugin>> plugins = new ArrayList<>();
        plugins.add(ElectrumTcpPlugin.class);
        return plugins;
    }
}

