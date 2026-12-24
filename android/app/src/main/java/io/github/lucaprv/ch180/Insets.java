package io.github.lucaprv.ch180;

import android.app.Activity;
import android.view.View;
import android.view.WindowInsets;

/** Tiene il contenuto fuori da barre di sistema, notch e tastiera (Android 15 disegna a tutto schermo). */
final class Insets {
    private Insets() {
    }

    @SuppressWarnings("deprecation") // Le versioni non deprecate mancano su Android 8-10.
    static void apply(View root) {
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                return insets.consumeSystemWindowInsets();
            }
        });
        root.requestApplyInsets();
    }

    @SuppressWarnings("deprecation")
    static void bars(Activity activity, View root, boolean dark) {
        int color = dark ? 0xFF10191E : 0xFFF3F1EC;
        root.setBackgroundColor(color);
        activity.getWindow().setStatusBarColor(color);
        activity.getWindow().setNavigationBarColor(color);
        View decor = activity.getWindow().getDecorView();
        // 0x10 = SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR (Android 8)
        int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10;
        int flags = decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(dark ? flags & ~light : flags | light);
    }
}
