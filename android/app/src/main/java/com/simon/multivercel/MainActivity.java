package com.simon.multivercel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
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
    private WebView loginWebView;
    private volatile boolean isCapturingAuth = false;
    private Handler pollHandler = new Handler(Looper.getMainLooper());
    private Runnable pollRunnable;

    // Chrome Mobile User Agent chuẩn để tránh bị Google OAuth chặn "disallowed_useragent"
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

        // 1. Header Bar
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setPadding(32, 20, 32, 20);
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
        subtitle.setText("Đăng nhập Google/Email xong -> Bấm nút xanh bên dưới để lưu");
        subtitle.setTextColor(Color.parseColor("#60a5fa"));
        subtitle.setTextSize(11);

        titleCol.addView(title);
        titleCol.addView(subtitle);

        Button btnClose = new Button(this);
        btnClose.setText("✕ Đóng");
        btnClose.setTextColor(Color.WHITE);
        btnClose.setBackgroundColor(Color.parseColor("#27272a"));
        btnClose.setTextSize(12);
        btnClose.setPadding(24, 12, 24, 12);
        btnClose.setOnClickListener(v -> dismissLoginDialog());

        header.addView(titleCol);
        header.addView(btnClose);
        layout.addView(header);

        // 2. Action Banner Nổi Bật (Nút màu xanh xác nhận lưu tài khoản)
        LinearLayout actionBanner = new LinearLayout(this);
        actionBanner.setOrientation(LinearLayout.HORIZONTAL);
        actionBanner.setPadding(24, 16, 24, 16);
        actionBanner.setBackgroundColor(Color.parseColor("#1e293b"));
        actionBanner.setGravity(Gravity.CENTER_VERTICAL);

        final Button btnSaveAccount = new Button(this);
        btnSaveAccount.setText("✅ ĐÃ ĐĂNG NHẬP XONG - BẤM VÀO ĐÂY ĐỂ LƯU");
        btnSaveAccount.setTextColor(Color.WHITE);
        btnSaveAccount.setBackgroundColor(Color.parseColor("#16a34a")); // Green accent
        btnSaveAccount.setTextSize(13);
        btnSaveAccount.setTypeface(null, android.graphics.Typeface.BOLD);
        btnSaveAccount.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.0f));
        btnSaveAccount.setOnClickListener(v -> {
            btnSaveAccount.setText("⏳ Đang trích xuất thông tin...");
            btnSaveAccount.setEnabled(false);
            extractVercelAuthFromWebView(loginWebView, false);
        });

        Button btnGoTokens = new Button(this);
        btnGoTokens.setText("🔑 Tokens");
        btnGoTokens.setTextColor(Color.parseColor("#93c5fd"));
        btnGoTokens.setBackgroundColor(Color.parseColor("#1e3a8a"));
        btnGoTokens.setTextSize(12);
        btnGoTokens.setPadding(20, 10, 20, 10);
        btnGoTokens.setOnClickListener(v -> {
            if (loginWebView != null) {
                loginWebView.loadUrl("https://vercel.com/account/tokens");
            }
        });

        actionBanner.addView(btnSaveAccount);
        actionBanner.addView(btnGoTokens);
        layout.addView(actionBanner);

        // 3. Login WebView
        loginWebView = new WebView(this);
        loginWebView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings loginSettings = loginWebView.getSettings();
        loginSettings.setJavaScriptEnabled(true);
        loginSettings.setDomStorageEnabled(true);
        loginSettings.setDatabaseEnabled(true);
        loginSettings.setUserAgentString(CHROME_MOBILE_UA);
        loginSettings.setUseWideViewPort(true);
        loginSettings.setLoadWithOverviewMode(true);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(loginWebView, true);

        loginWebView.setWebChromeClient(new WebChromeClient());
        loginWebView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && isUserLoggedInUrl(url)) {
                    extractVercelAuthFromWebView(view, true);
                }
            }
        });

        layout.addView(loginWebView);
        loginDialog.setContentView(layout);
        loginDialog.setOnDismissListener(d -> stopAutoPolling());
        loginDialog.show();

        // Nạp trang đăng nhập
        loginWebView.loadUrl("https://vercel.com/login");

        // Bắt đầu vòng lặp quét định kỳ (polling)
        startAutoPolling();
    }

    private boolean isUserLoggedInUrl(String url) {
        if (url == null) return false;
        if (!url.contains("vercel.com")) return false;
        // Nếu đã rời khỏi trang login, signup, oauth
        if (url.contains("/login") || url.contains("/signup") || url.contains("/oauth") || url.contains("accounts.google.com")) {
            return false;
        }
        return true;
    }

    private void startAutoPolling() {
        stopAutoPolling();
        pollRunnable = new Runnable() {
            @Override
            public void run() {
                if (loginDialog != null && loginDialog.isShowing() && loginWebView != null && !isCapturingAuth) {
                    String currentUrl = loginWebView.getUrl();
                    if (isUserLoggedInUrl(currentUrl)) {
                        extractVercelAuthFromWebView(loginWebView, true);
                    }
                    pollHandler.postDelayed(this, 1500);
                }
            }
        };
        pollHandler.postDelayed(pollRunnable, 2000);
    }

    private void stopAutoPolling() {
        if (pollRunnable != null) {
            pollHandler.removeCallbacks(pollRunnable);
            pollRunnable = null;
        }
    }

    private void dismissLoginDialog() {
        stopAutoPolling();
        if (loginDialog != null && loginDialog.isShowing()) {
            loginDialog.dismiss();
        }
    }

    /**
     * Chạy script ngầm bên trong loginWebView để trích xuất session hoặc tạo API Token trực tiếp
     */
    private void extractVercelAuthFromWebView(final WebView v, final boolean isAutoDetect) {
        if (v == null || (isCapturingAuth && isAutoDetect)) return;

        // Script thực thi ngầm trên trang Vercel
        String jsScript =
                "(async function() {\n" +
                "  let token = null;\n" +
                "  let user = null;\n" +
                "  let cookies = document.cookie || '';\n" +
                "  try {\n" +
                "    let res = await fetch('https://api.vercel.com/v2/user', { credentials: 'include' });\n" +
                "    if (res.ok) {\n" +
                "      let d = await res.json();\n" +
                "      user = d.user;\n" +
                "    }\n" +
                "  } catch(e) {}\n" +
                "  try {\n" +
                "    let tokRes = await fetch('https://api.vercel.com/v2/user-tokens', {\n" +
                "      method: 'POST',\n" +
                "      credentials: 'include',\n" +
                "      headers: { 'Content-Type': 'application/json' },\n" +
                "      body: JSON.stringify({ name: 'MultiVercel Mobile App' })\n" +
                "    });\n" +
                "    if (tokRes.ok) {\n" +
                "      let td = await tokRes.json();\n" +
                "      if (td && td.token && td.token.token) {\n" +
                "        token = td.token.token;\n" +
                "      }\n" +
                "    }\n" +
                "  } catch(e) {}\n" +
                "  if (!token) {\n" +
                "    for (let i = 0; i < localStorage.length; i++) {\n" +
                "      let k = localStorage.key(i);\n" +
                "      let val = localStorage.getItem(k);\n" +
                "      if (val && (val.startsWith('vercel_tok_') || (val.startsWith('eyJ') && val.length > 50))) {\n" +
                "        token = val;\n" +
                "        break;\n" +
                "      }\n" +
                "    }\n" +
                "  }\n" +
                "  if (!token) {\n" +
                "    try {\n" +
                "      let bt = document.body ? document.body.innerText : '';\n" +
                "      let mt = bt.match(/vercel_tok_[a-zA-Z0-9_-]+/);\n" +
                "      if (mt) token = mt[0];\n" +
                "    } catch(e) {}\n" +
                "  }\n" +
                "  if (!token && cookies.includes('_vercel_jwt=')) {\n" +
                "    let m = cookies.match(/_vercel_jwt=([^;]+)/);\n" +
                "    if (m && m[1]) token = m[1].trim();\n" +
                "  }\n" +
                "  return JSON.stringify({\n" +
                "    token: token,\n" +
                "    user: user,\n" +
                "    cookies: cookies,\n" +
                "    url: window.location.href\n" +
                "  });\n" +
                "})();";

        v.evaluateJavascript(jsScript, new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String rawJson) {
                if (rawJson == null || rawJson.equals("null") || rawJson.isEmpty()) {
                    if (!isAutoDetect) {
                        checkCookieManagerFallback();
                    }
                    return;
                }

                try {
                    // rawJson thường bị escape string từ evaluateJavascript
                    String jsonString = rawJson;
                    if (jsonString.startsWith("\"") && jsonString.endsWith("\"")) {
                        jsonString = new JSONObject("{\"d\":" + rawJson + "}").getString("d");
                    }

                    JSONObject resObj = new JSONObject(jsonString);
                    String token = resObj.optString("token", null);
                    JSONObject userObj = resObj.optJSONObject("user");
                    String cookies = resObj.optString("cookies", "");

                    // Nếu có userObj thì lấy thông tin
                    String name = "Vercel User";
                    String email = "";
                    if (userObj != null) {
                        email = userObj.optString("email", "");
                        name = userObj.optString("name", userObj.optString("username", "Vercel User"));
                    }

                    // Nếu không có token riêng, dùng cookie chuỗi
                    if ((token == null || token.isEmpty() || token.equals("null")) && cookies.contains("_vercel_jwt=")) {
                        String[] parts = cookies.split(";");
                        for (String part : parts) {
                            String p = part.trim();
                            if (p.startsWith("_vercel_jwt=")) {
                                token = p.substring("_vercel_jwt=".length()).trim();
                                break;
                            }
                        }
                    }

                    // Nếu vẫn chưa có token nhưng có cookies và user xác nhận
                    if ((token == null || token.isEmpty()) && !cookies.isEmpty() && userObj != null) {
                        token = cookies;
                    }

                    if (token != null && !token.isEmpty() && !token.equals("null")) {
                        isCapturingAuth = true;
                        final String finalToken = token;
                        final String finalName = name;
                        final String finalEmail = email;

                        runOnUiThread(() -> {
                            dismissLoginDialog();
                            Toast.makeText(MainActivity.this, "Đã lưu tài khoản: " + finalName, Toast.LENGTH_LONG).show();

                            if (webView != null) {
                                String notifyJs = "if (window.onVercelAuthCaptured) { window.onVercelAuthCaptured("
                                        + JSONObject.quote(finalToken) + ", "
                                        + JSONObject.quote(finalName) + ", "
                                        + JSONObject.quote(finalEmail) + "); }";
                                webView.evaluateJavascript(notifyJs, null);
                            }
                        });
                        return;
                    }

                    if (!isAutoDetect) {
                        checkCookieManagerFallback();
                    }

                } catch (Exception e) {
                    if (!isAutoDetect) {
                        checkCookieManagerFallback();
                    }
                }
            }
        });
    }

    private void checkCookieManagerFallback() {
        String cookies = CookieManager.getInstance().getCookie("https://vercel.com");
        if (cookies == null) {
            cookies = CookieManager.getInstance().getCookie("https://api.vercel.com");
        }

        if (cookies != null && (cookies.contains("_vercel_jwt=") || cookies.contains("_v-visitor-id="))) {
            String token = cookies;
            String[] parts = cookies.split(";");
            for (String part : parts) {
                String p = part.trim();
                if (p.startsWith("_vercel_jwt=")) {
                    token = p.substring("_vercel_jwt=".length()).trim();
                    break;
                }
            }

            final String finalToken = token;
            runOnUiThread(() -> {
                dismissLoginDialog();
                Toast.makeText(MainActivity.this, "Đã bắt thông tin phiên đăng nhập Vercel!", Toast.LENGTH_SHORT).show();
                if (webView != null) {
                    String notifyJs = "if (window.onVercelAuthCaptured) { window.onVercelAuthCaptured("
                            + JSONObject.quote(finalToken) + ", 'Vercel Account', ''); }";
                    webView.evaluateJavascript(notifyJs, null);
                }
            });
        } else {
            runOnUiThread(() -> {
                Toast.makeText(MainActivity.this, "Chưa thấy thông tin đăng nhập. Bạn hãy đăng nhập vào Dashboard Vercel trước rồi bấm lại nút này nhé!", Toast.LENGTH_LONG).show();
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (loginDialog != null && loginDialog.isShowing()) {
            dismissLoginDialog();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
