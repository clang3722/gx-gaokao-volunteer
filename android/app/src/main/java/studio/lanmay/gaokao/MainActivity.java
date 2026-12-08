// Author: clang (LanMay Studio · 岚芒工作室)
package studio.lanmay.gaokao;

import android.app.Activity;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.zip.GZIPInputStream;

public class MainActivity extends Activity {

    private WebView web;
    private ApiServer server;
    private SQLiteDatabase db;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient());
        setContentView(web, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File dbFile = new File(getFilesDir(), "gaokao.db");
                    if (!dbFile.exists() || dbFile.length() < 1024 * 1024) {
                        if (assetExists("gaokao.db.gz")) {
                            unzipDb(dbFile);
                        } else {
                            copyAsset("gaokao.db", dbFile);
                        }
                    }
                    db = SQLiteDatabase.openDatabase(dbFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY);
                    ApiServer.AssetsHolder.reader = new ApiServer.AssetsHolder.Reader() {
                        @Override
                        public byte[] read(String name) {
                            return readAsset(name);
                        }
                    };
                    server = new ApiServer(db, 8787);
                    server.start();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            web.loadUrl("http://127.0.0.1:8787/");
                        }
                    });
                } catch (final Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            showError(e);
                        }
                    });
                }
            }
        }).start();
    }

    private byte[] readAsset(String name) {
        try {
            InputStream in = getAssets().open(name);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            return bo.toByteArray();
        } catch (Exception e) {
            return null;
        }
    }

    private boolean assetExists(String name) {
        try {
            getAssets().open(name).close();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void copyAsset(String name, File out) throws Exception {
        InputStream in = getAssets().open(name);
        FileOutputStream fo = new FileOutputStream(out);
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) fo.write(buf, 0, n);
        fo.close();
        in.close();
    }

    private void unzipDb(File out) throws Exception {
        InputStream rawin = getAssets().open("gaokao.db.gz");
        GZIPInputStream in = new GZIPInputStream(rawin, 65536);
        FileOutputStream fo = new FileOutputStream(out);
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) fo.write(buf, 0, n);
        fo.close();
        in.close();
        rawin.close();
    }

    private void showError(Exception e) {
        TextView tv = new TextView(this);
        tv.setText("启动失败：" + e);
        tv.setPadding(40, 120, 40, 40);
        setContentView(tv);
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        if (db != null) db.close();
        super.onDestroy();
    }
}
