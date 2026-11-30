package com.simon.multivercel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private WebView webView;
    private Dialog loginDialog;
    private volatile boolean isCapturingAuth = false;

    // Chrome Mobile User Agent chuẩn để tránh lỗi "disallowed_useragent" của Google OAuth
    private static final String CHROME_MOBILE_UA =
            "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

    @Override
    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Đăng ký Javascript Bridge
        webView.addJavascriptInterface(new WebAppInterface(), "AndroidBridge");
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setWebChromeClient(new WebChromeClient());

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;

                String url = uri.toString();
                if (url.startsWith("file:///android_asset/")) {
                    return false;
                }

                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(intent);
                    return true;
                } catch (Exception e) {
                    return false;
                }
            }
        });

        webView.loadUrl("file:///android_asset/index.html");
    }

    public class WebAppInterface {
        @JavascriptInterface
        public boolean isAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public void startVercelLogin() {
            runOnUiThread(() -> openVercelLoginDialog());
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openVercelLoginDialog() {
        if (loginDialog != null && loginDialog.isShowing()) {
            return;
        }

        isCapturingAuth = false;
        loginDialog = new Dialog(this, android.R.style.Theme_Black_NoTitleBar_Fullscreen);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(Color.parseColor("#09090b"));

        // Header bar của Dialog
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setPadding(32, 24, 32, 24);
        header.setBackgroundColor(Color.parseColor("#121215"));
        header.setGravity(Gravity.CENTER_VERTICAL);

        LinearLayout titleCol = new LinearLayout(this);
        titleCol.setOrientation(LinearLayout.VERTICAL);
        titleCol.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.0f));

        TextView title = new TextView(this);
        title.setText("Đăng Nhập Vercel");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setTypeface(null, android.graphics.Typeface.BOLD);

        TextView subtitle = new TextView(this);
        subtitle.setText("Đăng nhập bằng Google / Email -> Tự động đồng bộ");
        subtitle.setTextColor(Color.parseColor("#a1a1aa"));
        subtitle.setTextSize(11);

        titleCol.addView(title);
        titleCol.addView(subtitle);

        Button btnClose = new Button(this);
        btnClose.setText("✕ Đóng");
        btnClose.setTextColor(Color.WHITE);
        btnClose.setBackgroundColor(Color.parseColor("#27272a"));
        btnClose.setTextSize(12);
        btnClose.setPadding(24, 12, 24, 12);
        btnClose.setOnClickListener(v -> loginDialog.dismiss());

        header.addView(titleCol);
        header.addView(btnClose);
        layout.addView(header);

        // WebView đăng nhập Vercel
        final WebView loginWebView = new WebView(this);
        loginWebView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings loginSettings = loginWebView.getSettings();
        loginSettings.setJavaScriptEnabled(true);
        loginSettings.setDomStorageEnabled(true);
        loginSettings.setDatabaseEnabled(true);
        loginSettings.setUserAgentString(CHROME_MOBILE_UA); // Tránh bị Google OAuth chặn
        loginSettings.setUseWideViewPort(true);
        loginSettings.setLoadWithOverviewMode(true);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(loginWebView, true);

        loginWebView.setWebChromeClient(new WebChromeClient());
        loginWebView.setWebViewClient(new WebViewClient() {
            private void checkAndExtractVercelAuth(String currentUrl) {
                if (isCapturingAuth) return;

                String cookies = CookieManager.getInstance().getCookie("https://vercel.com");
                if (cookies != null && cookies.contains("_vercel_jwt=")) {
                    String jwtToken = extractCookieValue(cookies, "_vercel_jwt");
                    if (jwtToken != null && !jwtToken.isEmpty() && jwtToken.length() > 20) {
                        isCapturingAuth = true;
                        fetchVercelUserInfoAndFinish(jwtToken);
                    }
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                checkAndExtractVercelAuth(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                checkAndExtractVercelAuth(url);
            }
        });

        layout.addView(loginWebView);
        loginDialog.setContentView(layout);
        loginDialog.show();

        // Nạp trang đăng nhập chính thức của Vercel
        loginWebView.loadUrl("https://vercel.com/login");
    }

    private String extractCookieValue(String cookieString, String key) {
        String[] parts = cookieString.split(";");
        for (String part : parts) {
            String trimmed = part.trim();
            if (trimmed.startsWith(key + "=")) {
                return trimmed.substring((key + "=").length()).trim();
            }
        }
        return null;
    }

    private void fetchVercelUserInfoAndFinish(final String jwtToken) {
        runOnUiThread(() -> Toast.makeText(this, "Đã phát hiện thông tin đăng nhập! Đang xác thực...", Toast.LENGTH_SHORT).show());

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL("https://api.vercel.com/v2/user");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Authorization", "Bearer " + jwtToken);
                conn.setRequestProperty("Accept", "application/json");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);

                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();

                    JSONObject res = new JSONObject(sb.toString());
                    JSONObject userObj = res.optJSONObject("user");

                    final String email = userObj != null ? userObj.optString("email", "") : "";
                    final String name = userObj != null ? (userObj.optString("name", userObj.optString("username", "Vercel User"))) : "Vercel User";

                    runOnUiThread(() -> {
                        if (loginDialog != null && loginDialog.isShowing()) {
                            loginDialog.dismiss();
                        }
                        Toast.makeText(MainActivity.this, "Đăng nhập Vercel thành công: " + name, Toast.LENGTH_LONG).show();

                        // Gửi sự kiện về Web UI
                        if (webView != null) {
                            String js = "if (window.onVercelAuthCaptured) { window.onVercelAuthCaptured("
                                    + JSONObject.quote(jwtToken) + ", "
                                    + JSONObject.quote(name) + ", "
                                    + JSONObject.quote(email) + "); }";
                            webView.evaluateJavascript(js, null);
                        }
                    });
                } else {
                    // Nếu v2/user không trả 200 ngay, vẫn chuyển JWT token về app để client thử xử lý
                    runOnUiThread(() -> {
                        if (loginDialog != null && loginDialog.isShowing()) {
                            loginDialog.dismiss();
                        }
                        if (webView != null) {
                            String js = "if (window.onVercelAuthCaptured) { window.onVercelAuthCaptured("
                                    + JSONObject.quote(jwtToken) + ", 'Vercel Account', ''); }";
                            webView.evaluateJavascript(js, null);
                        }
                    });
                }
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @Override
    public void onBackPressed() {
        if (loginDialog != null && loginDialog.isShowing()) {
            loginDialog.dismiss();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
