package io.github.lucaprv.ch180;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Mostra l'interfaccia inclusa nell'app. Le richieste di rete passano da {@link Http}, mai dalla pagina. */
public class MainActivity extends Activity {
    // Dominio riservato da Android ai file locali delle app: non viene mai contattato.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int LOGIN = 1;

    private final ExecutorService network = Executors.newCachedThreadPool();
    private FrameLayout root;
    private WebView web;
    private Vault vault;

    @Override
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        vault = new Vault(this);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        Insets.apply(root);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSaveFormData(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setBackgroundColor(0);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setWebViewClient(new LocalClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl(HOME);
    }

    /** Serve soltanto i file dell'app e blocca tutto il resto. */
    private final class LocalClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if ("https".equals(url.getScheme()) && HOST.equals(url.getHost()) && path != null && path.matches("/[a-z0-9-]+\\.(html|css|js)")) {
                String type = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css" : "text/javascript";
                try {
                    return new WebResourceResponse(type, "UTF-8", getAssets().open("www" + path));
                } catch (IOException e) {
                    // Cade nella risposta 404.
                }
            }
            Map<String, String> headers = new HashMap<String, String>();
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true; // L'interfaccia non naviga mai.
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }
    }

    private void script(final String code) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!isDestroyed()) web.evaluateJavascript(code, null);
            }
        });
    }

    /** Funzioni disponibili all'interfaccia, che è composta solo da file dell'app. */
    private final class Bridge {
        @JavascriptInterface
        public void request(final int id, final String method, final String url, final String headers, final String body, final int timeout) {
            network.execute(new Runnable() {
                @Override
                public void run() {
                    String result;
                    try {
                        Http.Answer answer = Http.send(method, url, headers, body, timeout);
                        result = id + "," + answer.status + "," + Http.quote(answer.body);
                    } catch (Exception e) {
                        // Solo il tipo: il messaggio può contenere l'indirizzo.
                        result = id + ",0," + Http.quote(e.getClass().getSimpleName());
                    }
                    script("onHttp(" + result + ")");
                }
            });
        }

        @JavascriptInterface
        public String load() {
            return vault.load();
        }

        @JavascriptInterface
        public boolean save(String text) {
            return vault.save(text);
        }

        @JavascriptInterface
        public void clear() {
            vault.clear();
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "?";
            }
        }

        @JavascriptInterface
        public void look(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Insets.bars(MainActivity.this, root, dark);
                }
            });
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            if (!url.startsWith("https://github.com/")) return;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (ActivityNotFoundException ignored) {
                // Nessun browser installato.
            }
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    clipboard.setPrimaryClip(ClipData.newPlainText("Termo CH180", text));
                }
            });
        }

        @JavascriptInterface
        public void haLogin(final String authorize, final String redirect) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent intent = new Intent(MainActivity.this, HaLoginActivity.class);
                    intent.putExtra(HaLoginActivity.URL, authorize);
                    intent.putExtra(HaLoginActivity.REDIRECT, redirect);
                    startActivityForResult(intent, LOGIN);
                }
            });
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != LOGIN) return;
        String code = data == null ? null : data.getStringExtra(HaLoginActivity.CODE);
        String state = data == null ? null : data.getStringExtra(HaLoginActivity.STATE);
        String error = data == null ? null : data.getStringExtra(HaLoginActivity.ERROR);
        script("onHaLogin(" + Http.quote(code) + "," + Http.quote(state) + "," + Http.quote(error) + ")");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? appBack() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        network.shutdown();
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
