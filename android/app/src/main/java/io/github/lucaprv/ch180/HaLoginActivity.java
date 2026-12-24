package io.github.lucaprv.ch180;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.TextUtils;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Pagina di accesso del Home Assistant dell'utente. Non ha accesso alle funzioni dell'app. */
public class HaLoginActivity extends Activity {
    static final String URL = "url";
    static final String REDIRECT = "redirect";
    static final String CODE = "code";
    static final String STATE = "state";
    static final String ERROR = "error";

    private LinearLayout root;
    private WebView web;
    private TextView address;
    private String redirect;
    private boolean done;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        redirect = getIntent().getStringExtra(REDIRECT);
        String url = getIntent().getStringExtra(URL);
        if (url == null || redirect == null) {
            finish();
            return;
        }
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        address = new TextView(this);
        int gap = (int) (14 * getResources().getDisplayMetrics().density);
        address.setPadding(gap, gap, gap, gap);
        address.setTextSize(15);
        address.setTextColor(dark ? 0xFFEDF1F2 : 0xFF15242C);
        address.setSingleLine(true);
        address.setEllipsize(TextUtils.TruncateAt.END);
        web = new WebView(this);
        root.addView(address);
        root.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        Insets.apply(root);
        Insets.bars(this, root, dark);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new LoginClient());
        show(url);
        web.loadUrl(url);
    }

    /** Mostra il sito reale, così si vede a chi si dà la password. */
    private void show(String url) {
        Uri uri = Uri.parse(url);
        address.setText(uri.getScheme() + "://" + uri.getEncodedAuthority());
    }

    private boolean finished(String url) {
        if (url == null || !url.startsWith(redirect)) return false;
        if (!done) {
            Uri uri = Uri.parse(url);
            end(new Intent().putExtra(CODE, uri.getQueryParameter("code")).putExtra(STATE, uri.getQueryParameter("state")));
        }
        return true;
    }

    private void end(Intent result) {
        if (done) return;
        done = true;
        web.stopLoading();
        setResult(RESULT_OK, result);
        finish();
    }

    private final class LoginClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (finished(request.getUrl().toString())) return true;
            String scheme = request.getUrl().getScheme();
            return !"https".equals(scheme) && !"http".equals(scheme);
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            if (!finished(url)) show(url);
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            end(new Intent().putExtra(ERROR, "ssl"));
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) end(new Intent().putExtra(ERROR, "network"));
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            // La sessione web non serve più: l'app usa il proprio token.
            CookieManager.getInstance().removeAllCookies(null);
            WebStorage.getInstance().deleteAllData();
            root.removeAllViews();
            web.destroy();
        }
        super.onDestroy();
    }
}
