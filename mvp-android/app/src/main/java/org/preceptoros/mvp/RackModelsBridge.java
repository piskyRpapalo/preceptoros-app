package org.preceptoros.mvp;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.InputType;
import android.webkit.WebView;
import android.widget.EditText;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;

/**
 * The existing model picker's link to the rack: the catalog and one streamed turn through the owner's own
 * APP gateway (the same Tailscale Serve origin PrivateTalkBridge stores), plus Android's own TextToSpeech.
 * The gateway decides who is the owner (Serve identity); a message from this page never grants itself OWNER.
 * Every state the page shows comes from an event here: request sent, first token, tokens, done, error,
 * cancel, speech start, speech end. Nothing is timed or simulated.
 */
final class RackModelsBridge {
    private static final int MAX_CATALOG = 262144;
    private final MainActivity activity;
    private final SharedPreferences settings;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ExecutorService talker = Executors.newSingleThreadExecutor();
    private final java.util.concurrent.ScheduledExecutorService idle = Executors.newSingleThreadScheduledExecutor();
    private final AtomicReference<HttpsURLConnection> current = new AtomicReference<>();
    private final AtomicReference<LocalModelRunner.Http> localCurrent = new AtomicReference<>();
    private final java.util.concurrent.atomic.AtomicBoolean cancelled = new java.util.concurrent.atomic.AtomicBoolean();
    private final java.util.concurrent.atomic.AtomicBoolean talking = new java.util.concurrent.atomic.AtomicBoolean();
    private final LocalModelRunner local;
    private final LocalHarness harness;
    private TextToSpeech tts;
    private boolean ttsReady;
    private JavaScriptReplyProxy speechReply;

    private RackModelsBridge(MainActivity activity) {
        this.activity = activity;
        settings = activity.getSharedPreferences("preceptoros.private_talk", Context.MODE_PRIVATE);
        local = new LocalModelRunner(activity);
        harness = new LocalHarness(activity);
        idle.scheduleWithFixedDelay(() -> {
            if (local.running() && !talking.get() && local.idleMs() > LocalModelRunner.IDLE_UNLOAD_MS) local.stop("idle_unload");
        }, 30, 30, java.util.concurrent.TimeUnit.SECONDS);
    }

    /** Android asks for memory back: the local model goes first, before any other app of the person's. */
    void onTrimMemory(int level) {
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW && local.running()) {
            LocalModelRunner.Http h = localCurrent.getAndSet(null);
            if (h != null) h.close();
            new Thread(() -> local.stop("memory_trim"), "preceptoros-local-trim").start();
        }
    }

    static RackModelsBridge install(MainActivity activity, WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return null;
        RackModelsBridge bridge = new RackModelsBridge(activity);
        WebViewCompat.addWebMessageListener(web, "PreceptorModelsNative", Collections.singleton(OwnerFrameAccess.ORIGIN),
            (view, message, origin, main, reply) -> {
                if (!OwnerFrameAccess.accepts(origin == null ? null : origin.toString(), main,
                        activity.ownPageVerified(), view.getUrl())) return;
                String raw = message.getData();
                if (raw == null || raw.length() > 70000) return;
                bridge.handle(raw, reply);
            });
        return bridge;
    }

    void close() {
        cancel();
        idle.shutdownNow();
        talker.shutdownNow();
        local.stop("app_closed");
        worker.shutdownNow();
        if (tts != null) tts.shutdown();
    }

    private String origin() { return settings.getString("serve_origin", ""); }

    private void post(JavaScriptReplyProxy reply, String id, JSONObject body) {
        try { body.put("id", id); } catch (JSONException ignored) { return; }
        String text = body.toString();
        activity.runOnUiThread(() -> reply.postMessage(text));
    }
    private static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (JSONException ignored) { }
        return o;
    }
    private static JSONObject event(String e, Object... kv) {
        JSONObject o = obj(kv);
        try { o.put("e", e); } catch (JSONException ignored) { }
        return obj("ev", o);
    }

    private void handle(String raw, JavaScriptReplyProxy reply) {
        String id = "";
        try {
            JSONObject m = new JSONObject(raw);
            id = m.optString("id");
            if (!id.matches("[a-f0-9]{32}")) return;
            final String rid = id;
            switch (m.optString("op")) {
                case "status":
                    worker.execute(() -> {
                        JSONObject st = obj("configured", PrivateTalkBridge.validOrigin(origin()), "tts", ttsState(),
                            "local_runner", local.runner().canExecute() ? "PACKAGED" : "NO_DATA(runner_not_packaged)");
                        try { st.put("harness", harness.status()); } catch (JSONException ignored) { }
                        post(reply, rid, st);
                    });
                    return;
                case "configure": activity.runOnUiThread(() -> configure(reply, rid)); return;
                case "list": worker.execute(() -> list(reply, rid)); return;
                case "chat": {
                    String model = m.optString("modelo");
                    JSONArray msgs = m.optJSONArray("mensajes");
                    if (model.isEmpty() || model.length() > 140 || msgs == null || msgs.length() == 0) {
                        post(reply, rid, event("error", "cause", "request_invalid"));
                        return;
                    }
                    boolean localModel = model.startsWith(LocalModelRunner.DEVICE + "/");
                    String requestId = m.optString("request_id", "");
                    JSONObject last = msgs.optJSONObject(msgs.length() - 1);
                    if (!localModel && (!requestId.matches("app-[a-f0-9]{32}") ||
                            last == null || !"user".equals(last.optString("role")) ||
                            !(last.opt("content") instanceof String))) {
                        post(reply, rid, event("error", "cause", "colony_request_invalid"));
                        return;
                    }
                    boolean rag = localModel && m.optBoolean("rag", false);
                    cancelled.set(false);
                    talker.execute(() -> turn(reply, rid, model, msgs, rag, localModel, requestId));
                    return;
                }
                case "cancel": cancel(); post(reply, rid, obj("cancel_requested", true)); return;
                case "unload":
                    worker.execute(() -> { local.stop("owner_unloaded"); post(reply, rid, obj("unloaded", true)); });
                    return;
                case "speak": activity.runOnUiThread(() -> speak(reply, rid, m.optString("texto"))); return;
                case "stop_speech":
                    activity.runOnUiThread(() -> { if (tts != null) tts.stop(); post(reply, rid, event("speak_stopped")); });
                    return;
                default: post(reply, rid, event("error", "cause", "request_invalid"));
            }
        } catch (JSONException invalid) {
            if (!id.isEmpty()) post(reply, id, event("error", "cause", "request_invalid"));
        }
    }

    private void configure(JavaScriptReplyProxy reply, String id) {
        EditText input = new EditText(activity);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setText(origin());
        new AlertDialog.Builder(activity)
            .setTitle("Rack models")
            .setMessage("Enter the HTTPS Tailscale Serve origin of your own PreceptorOS APP. Your questions are sent only there; it decides whether you are the owner.")
            .setView(input)
            .setPositiveButton("Save", (d, w) -> {
                String value = input.getText().toString().trim();
                boolean ok = PrivateTalkBridge.validOrigin(value) && settings.edit().putString("serve_origin", value).commit();
                post(reply, id, obj("configured", ok, "cause", ok ? "configured" : "serve_origin_invalid"));
            })
            .setNegativeButton("Cancel", (d, w) -> post(reply, id, obj("configured", PrivateTalkBridge.validOrigin(origin()), "cause", "owner_cancelled")))
            .show();
    }

    private HttpsURLConnection open(String base, String path, String method) throws IOException {
        HttpsURLConnection c = (HttpsURLConnection) new URL(base + path).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        c.setConnectTimeout(8000);
        c.setRequestMethod(method);
        c.setRequestProperty("Origin", base);
        return c;
    }

    private void list(JavaScriptReplyProxy reply, String id) {
        JSONObject merged = obj("devices", new JSONArray(), "models", new JSONArray());
        try {
            JSONObject phone = local.catalog();
            JSONArray models = phone.getJSONArray("models");
            merged.getJSONArray("devices").put(obj("id", LocalModelRunner.DEVICE, "state", "ONLINE", "models", models.length(),
                "last_stop", phone.optString("last_stop")));
            for (int i = 0; i < models.length(); i++) merged.getJSONArray("models").put(models.get(i));
            merged.put("harness", harness.status());
        } catch (JSONException ignored) { }
        String base = origin();
        if (!PrivateTalkBridge.validOrigin(base)) {
            try { merged.getJSONArray("devices").put(obj("id", "rack", "state", "NO_DATA", "cause", "serve_not_configured")); }
            catch (JSONException ignored) { }
            post(reply, id, obj("ok", true, "catalog", merged, "rack_cause", "serve_not_configured"));
            return;
        }
        HttpsURLConnection c = null;
        try {
            c = open(base, "/api/modelos", "GET");
            c.setReadTimeout(30000);
            c.setRequestProperty("Accept", "application/json");
            int code = c.getResponseCode();
            InputStream in = code == 200 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            if (in != null) try (InputStream input = in) {
                byte[] block = new byte[4096]; int n;
                while ((n = input.read(block)) != -1) {
                    if (bytes.size() + n > MAX_CATALOG) throw new IOException("catalog_too_large");
                    bytes.write(block, 0, n);
                }
            }
            JSONObject body = new JSONObject(bytes.toString("UTF-8"));
            if (code != 200) {
                String cause = body.optString("causa", "http_" + code);
                rackDown(reply, id, merged, cause.matches("[a-z0-9_]{1,96}") ? cause : "http_" + code);
                return;
            }
            JSONArray dv = body.optJSONArray("devices"), md = body.optJSONArray("models");
            for (int i = 0; dv != null && i < dv.length(); i++) merged.getJSONArray("devices").put(dv.get(i));
            for (int i = 0; md != null && i < md.length(); i++) merged.getJSONArray("models").put(md.get(i));
            post(reply, id, obj("ok", true, "catalog", merged));
        } catch (IOException | JSONException e) {
            rackDown(reply, id, merged, "gateway_unreachable");
        } finally { if (c != null) c.disconnect(); }
    }

    private void rackDown(JavaScriptReplyProxy reply, String id, JSONObject merged, String cause) {
        try { merged.getJSONArray("devices").put(obj("id", "rack", "state", "OFFLINE", "cause", cause)); }
        catch (JSONException ignored) { }
        post(reply, id, obj("ok", true, "catalog", merged, "rack_cause", cause));
    }

    /** One turn: harness (sources) first, then the chosen model's own route. */
    private void turn(JavaScriptReplyProxy reply, String id, String model, JSONArray msgs,
                      boolean rag, boolean localModel, String requestId) {
        talking.set(true);
        try {
            if (!localModel) {
                String text = msgs.getJSONObject(msgs.length() - 1).getString("content");
                JSONArray message = new JSONArray().put(obj("role", "user", "content", text));
                chat(reply, id, obj("modelo", model, "mensajes", message, "request_id", requestId)
                    .toString().getBytes(StandardCharsets.UTF_8));
                return;
            }
            JSONArray sent = new JSONArray(msgs.toString());
            JSONObject last = sent.getJSONObject(sent.length() - 1);
            if (rag && "user".equals(last.optString("role"))) {
                JSONArray sources = harness.retrieve(last.optString("content"), 4);
                JSONArray shown = new JSONArray();
                for (int i = 0; i < sources.length(); i++) {
                    JSONObject s = sources.getJSONObject(i);
                    String t = s.getString("text");
                    shown.put(obj("n", s.getInt("n"), "file", s.getString("file"), "excerpt", t.length() > 160 ? t.substring(0, 160) + "…" : t));
                }
                post(reply, id, obj("ev", obj("e", "sources", "sources", shown)));
                last.put("content", LocalHarness.withSources(last.optString("content"), sources));
            }
            localTurn(reply, id, model, sent);
        } catch (JSONException e) {
            post(reply, id, event("error", "cause", "request_invalid"));
        } finally { talking.set(false); }
    }

    private void localTurn(JavaScriptReplyProxy reply, String id, String model, JSONArray msgs) throws JSONException {
        java.io.File f = local.resolve(model.substring(LocalModelRunner.DEVICE.length() + 1));
        if (f == null) { post(reply, id, event("error", "cause", "local_model_not_found")); return; }
        LocalModelRunner.Events ev = e -> {
            if (cancelled.get()) return false;
            if (!"loading_tick".equals(e.optString("e"))) post(reply, id, obj("ev", e));
            return true;
        };
        post(reply, id, event("sent"));
        String cause = local.ensure(f, ev);
        if (cause != null) { if ("cancelled".equals(cause)) post(reply, id, event("cancelled")); return; }
        JSONArray withSystem = new JSONArray().put(obj("role", "system", "content", harness.system()));
        for (int i = 0; i < msgs.length(); i++) withSystem.put(msgs.get(i));
        String text = local.stream(withSystem, ev, localCurrent);
        if (text == null && cancelled.get()) post(reply, id, event("cancelled"));
    }

    private void chat(JavaScriptReplyProxy reply, String id, byte[] body) {
        String base = origin();
        if (!PrivateTalkBridge.validOrigin(base)) { post(reply, id, event("error", "cause", "serve_not_configured")); return; }
        HttpsURLConnection c = null;
        boolean ended = false;
        try {
            c = open(base, "/api/modelos/charla", "POST");
            current.set(c);
            c.setReadTimeout(200000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Accept", "application/x-ndjson");
            c.setFixedLengthStreamingMode(body.length);
            post(reply, id, event("sent"));
            try (OutputStream out = c.getOutputStream()) { out.write(body); }
            int code = c.getResponseCode();
            if (code != 200) {
                String cause = "http_" + code;
                InputStream err = c.getErrorStream();
                if (err != null) try (InputStream e = err) {
                    byte[] b = new byte[2048]; int n = e.read(b);
                    if (n > 0) cause = new JSONObject(new String(b, 0, n, StandardCharsets.UTF_8)).optString("causa", cause);
                } catch (JSONException | IOException ignored) { }
                post(reply, id, event("error", "cause", cause.matches("[a-z0-9_]{1,96}") ? cause : "http_" + code));
                ended = true;
                return;
            }
            try (BufferedReader lines = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = lines.readLine()) != null) {
                    if (line.length() > 65536) break;
                    JSONObject ev = new JSONObject(line);
                    String e = ev.optString("e");
                    if (!e.matches("stored|loading|token|committed|done|error")) continue;
                    post(reply, id, obj("ev", ev));
                    if (e.equals("done") || e.equals("error")) { ended = true; return; }
                }
            }
        } catch (IOException | JSONException e) {
            if (current.get() == null) { post(reply, id, event("cancelled")); ended = true; return; }
        } finally {
            if (c != null) c.disconnect();
            boolean wasCancelled = current.getAndSet(null) == null;
            if (!ended) post(reply, id, wasCancelled ? event("cancelled") : event("error", "cause", "gateway_stream_interrupted"));
        }
    }

    private void cancel() {
        cancelled.set(true);
        LocalModelRunner.Http h = localCurrent.getAndSet(null);
        if (h != null) new Thread(h::close, "preceptoros-local-cancel").start();
        HttpsURLConnection c = current.getAndSet(null);
        if (c != null) new Thread(c::disconnect, "preceptoros-rack-cancel").start();
    }

    private String ttsState() { return tts == null ? "NOT_STARTED" : ttsReady ? "READY" : "NO_DATA"; }

    private void speak(JavaScriptReplyProxy reply, String id, String text) {
        if (text == null || text.trim().isEmpty() || text.length() > 3900) { post(reply, id, event("speak_error", "cause", "speech_text_invalid")); return; }
        speechReply = reply;
        Runnable say = () -> {
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String u) { post(speechReply, u, event("speak_start")); }
                @Override public void onDone(String u) { post(speechReply, u, event("speak_done")); }
                @Override public void onError(String u) { post(speechReply, u, event("speak_error", "cause", "tts_engine_error")); }
                @Override public void onStop(String u, boolean interrupted) { post(speechReply, u, event("speak_stopped")); }
            });
            int r = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
            if (r != TextToSpeech.SUCCESS) post(reply, id, event("speak_error", "cause", "tts_rejected"));
        };
        if (tts != null && ttsReady) { say.run(); return; }
        if (tts != null) { post(reply, id, event("speak_error", "cause", "tts_not_ready")); return; }
        tts = new TextToSpeech(activity, status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (!ttsReady) { post(reply, id, event("speak_error", "cause", "tts_unavailable")); return; }
            Locale es = new Locale("es", "ES");
            if (tts.isLanguageAvailable(es) >= TextToSpeech.LANG_AVAILABLE) tts.setLanguage(es);
            say.run();
        });
    }
}
