package org.interchained.elara;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(com.capacitorjs.plugins.clipboard.ClipboardPlugin.class);
    registerPlugin(com.capacitorjs.plugins.camera.CameraPlugin.class);
    registerPlugin(com.capacitorjs.plugins.haptics.HapticsPlugin.class);
    registerPlugin(com.capacitorjs.plugins.preferences.PreferencesPlugin.class);
    registerPlugin(com.elara.electrumtcp.ElectrumTcpPlugin.class);

    super.onCreate(savedInstanceState);
    
    WebView.setWebContentsDebuggingEnabled(true);
    
    new WebView(getApplicationContext()).destroy();
  }
}
