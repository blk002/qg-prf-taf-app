package com.qgdaprf.taf;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        liftContentAboveKeyboard();
    }

    /**
     * No Android 15+ a tela vai até a borda e o adjustResize deixa de encolher o app. O Capacitor
     * desconta só as barras do sistema, então o teclado cobria os campos. Aqui entra a parte do
     * teclado que passa das barras (as barras já viram margem do WebView).
     */
    private void liftContentAboveKeyboard() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            int keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            int bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            ).bottom;
            view.setPadding(0, 0, 0, Math.max(0, keyboard - bars));
            return insets;
        });
        ViewCompat.requestApplyInsets(content);
    }
}
