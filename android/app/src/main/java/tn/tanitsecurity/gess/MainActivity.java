package tn.tanitsecurity.gess;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

/** TANIT-GESS Mobile : les pages de l'application (assets/www) dans une WebView, connectées au serveur Netlify. */
public class MainActivity extends Activity {
    static final String ORIGINE = "https://appassets.androidplatform.net";
    static final String ACCUEIL = ORIGINE + "/assets/www/index.html";

    private WebView vue;
    private WebView vueImpression;   // gardée en mémoire pendant l'impression
    private WebViewAssetLoader chargeur;

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            return chargeur.shouldInterceptRequest(r.getUrl());
        }
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (u.toString().startsWith(ORIGINE)) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {
                Toast.makeText(MainActivity.this, "Aucune application pour ouvrir ce lien", Toast.LENGTH_SHORT).show();
            }
            return true;   // tel:, mailto:, geo:, sites web -> applications du téléphone
        }
    }

    /** Pont appelé par la page : window.TanitNatif.imprimer(html, titre) */
    public class Natif {
        @JavascriptInterface
        public void imprimer(final String html, final String titre) {
            runOnUiThread(() -> imprimerHtml(html, titre));
        }
    }

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        chargeur = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        vue = new WebView(this);
        WebSettings s = vue.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        vue.setWebViewClient(new Client());
        vue.addJavascriptInterface(new Natif(), "TanitNatif");
        setContentView(vue);
        if (etat != null) vue.restoreState(etat); else vue.loadUrl(ACCUEIL);
    }

    private void imprimerHtml(String html, String titre) {
        final String nom = (titre == null || titre.isEmpty()) ? "TANIT-GESS" : titre;
        vueImpression = new WebView(this);
        vueImpression.setWebViewClient(new Client() {
            private boolean fait = false;
            @Override
            public void onPageFinished(WebView v, String url) {
                if (fait) return;
                fait = true;
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                pm.print(nom, v.createPrintDocumentAdapter(nom),
                        new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            }
        });
        vueImpression.loadDataWithBaseURL(ORIGINE + "/assets/www/", html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle etat) {
        super.onSaveInstanceState(etat);
        vue.saveState(etat);
    }

    @Override
    public void onBackPressed() {
        // bouton Retour du téléphone : « ‹ Retour » de l'application, sinon on quitte
        vue.evaluateJavascript("(window.app && app.retour && app.retour()) ? 1 : 0", r -> {
            if (!"1".equals(r)) MainActivity.super.onBackPressed();
        });
    }
}
