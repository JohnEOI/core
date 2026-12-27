package app.core.studentos;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

@CapacitorPlugin(name = "CoreNative")
public class CoreNativePlugin extends Plugin {
    private static JSObject pendingShare = null;
    private static CoreNativePlugin activeInstance = null;

    @Override
    public void load() {
        activeInstance = this;
    }

    public static void captureShareIntent(Context ctx, Intent intent) {
        String type = intent.getType();
        if (type == null) return;
        JSObject payload = new JSObject();
        payload.put("mimeType", type);

        if ("text/plain".equals(type)) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) {
                payload.put("kind", "text");
                payload.put("text", text);
                dispatchShare(payload);
            }
        } else if (type.startsWith("image/") || "application/pdf".equals(type)) {
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri != null) {
                try {
                    ContentResolver resolver = ctx.getContentResolver();
                    String fileName = queryFileName(resolver, uri);
                    InputStream is = resolver.openInputStream(uri);
                    if (is != null) {
                        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                        byte[] chunk = new byte[8192];
                        int n;
                        int total = 0;
                        int maxBytes = 12 * 1024 * 1024; // 12 MB safety cap
                        while ((n = is.read(chunk)) != -1 && total < maxBytes) {
                            buffer.write(chunk, 0, n);
                            total += n;
                        }
                        is.close();
                        String b64 = Base64.encodeToString(buffer.toByteArray(), Base64.NO_WRAP);
                        payload.put("kind", type.startsWith("image/") ? "image" : "pdf");
                        payload.put("fileName", fileName);
                        payload.put("base64", b64);
                        dispatchShare(payload);
                    }
                } catch (Exception e) {
                    payload.put("kind", "error");
                    payload.put("error", e.getMessage());
                    dispatchShare(payload);
                }
            }
        }
    }

    private static String queryFileName(ContentResolver resolver, Uri uri) {
        String name = "shared_file";
        try (Cursor c = resolver.query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) name = c.getString(idx);
            }
        } catch (Exception ignored) {}
        return name;
    }

    private static void dispatchShare(JSObject payload) {
        pendingShare = payload;
        if (activeInstance != null) {
            activeInstance.notifyListeners("shareReceived", payload);
        }
    }

    @PluginMethod
    public void getPendingShare(PluginCall call) {
        JSObject result = new JSObject();
        result.put("share", pendingShare);
        pendingShare = null;
        call.resolve(result);
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        Integer hour = call.getInt("hour", 7);
        Integer minute = call.getInt("minute", 0);
        String label = call.getString("label", "Core Execution Block");
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, hour)
                .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, false);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("ok", true));
        } catch (Exception e) {
            call.reject("Could not open Android Alarm app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void insertCalendarEvent(PluginCall call) {
        String title = call.getString("title", "Core Task");
        String description = call.getString("description", "");
        Long startMs = call.getLong("startMs", System.currentTimeMillis());
        Long endMs = call.getLong("endMs", startMs + 3600000L);
        try {
            Intent intent = new Intent(Intent.ACTION_INSERT)
                .setData(CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.Events.TITLE, title)
                .putExtra(CalendarContract.Events.DESCRIPTION, description)
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMs)
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endMs);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("ok", true));
        } catch (Exception e) {
            call.reject("Could not open Android Calendar: " + e.getMessage());
        }
    }
}
