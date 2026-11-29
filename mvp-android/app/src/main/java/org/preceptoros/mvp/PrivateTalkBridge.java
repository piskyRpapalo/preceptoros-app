package org.preceptoros.mvp;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.text.InputType;
import android.webkit.WebView;
import android.widget.EditText;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

/** The installed OWNER app's link to the existing private Talk route. */
final class PrivateTalkBridge {
    private static final String APP_ORIGIN = OwnerFrameAccess.ORIGIN;
    private static final String PREF_ORIGIN = "serve_origin";
    private static final int MAX_BYTES = 1023;
    private static final int HISTORY_MAX_BYTES = 256 * 1024;
    // One unresolved operation, not a transcript or a second conversation store.
    private static final String PREF_PENDING_ID = "pending_request_id";
    private static final String PREF_PENDING_HASH = "pending_request_hash";
    private static final String PREF_PENDING_ORIGIN = "pending_request_origin";
    private static final String PREF_PENDING_TERMINAL = "pending_request_terminal";
    private static final String PREF_PENDING_ACK = "pending_request_ack_required";
    private final MainActivity activity;
    private final SharedPreferences settings;
    private final AtomicBoolean sending = new AtomicBoolean();
    private boolean configuring;

    private PrivateTalkBridge(MainActivity activity) {
        this.activity = activity;
        settings = activity.getSharedPreferences("preceptoros.private_talk", Context.MODE_PRIVATE);
    }

    static void install(MainActivity activity, WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        PrivateTalkBridge bridge = new PrivateTalkBridge(activity);
        WebViewCompat.addWebMessageListener(web, "PreceptorPrivateTalkNative",
                Collections.singleton(APP_ORIGIN), (view, message, origin, main, reply) -> {
                    if (!OwnerFrameAccess.accepts(origin == null ? null : origin.toString(),
                            main, activity.ownPageVerified(), view.getUrl())) return;
                    bridge.handle(message.getData(), reply);
                });
    }

    static boolean validOrigin(String origin) {
        return origin != null && origin.length() <= 253
                && origin.matches("https://(?:[a-z0-9-]+\\.){2,}ts\\.net");
    }

    private String savedOrigin() {
        return settings.getString(PREF_ORIGIN, "");
    }

    private void handle(String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > 2048) return;
        String id = "";
        try {
            JSONObject message = new JSONObject(raw);
            id = message.optString("id");
            if (!id.matches("[a-f0-9]{32}")) return;
            String operation = message.optString("op");
            if ("configure".equals(operation) && message.length() == 2) {
                configure(reply, id);
            } else if ("status".equals(operation) && message.length() == 2) {
                if (validOrigin(savedOrigin())) {
                    JSONObject status = unavailable("authentication", "private_talk_auth_unverified");
                    if (savedOrigin().equals(settings.getString(PREF_PENDING_ORIGIN, ""))) {
                        String pendingId = settings.getString(PREF_PENDING_ID, "");
                        if (validRequestId(pendingId)) {
                            status.put("request_id", pendingId);
                            status.put("pending_terminal", settings.getBoolean(PREF_PENDING_TERMINAL, false));
                        }
                    }
                    emit(reply, id, status);
                } else {
                    emit(reply, id, unavailable("connection", "private_talk_serve_not_configured"));
                }
            } else if ("send".equals(operation) && message.opt("texto") instanceof String
                    && (message.length() == 3 || (message.length() == 4 && message.has("request_id")))) {
                String text = message.getString("texto").trim();
                String requested = message.has("request_id") ? message.optString("request_id") : null;
                if (text.isEmpty() || text.codePointCount(0, text.length()) > 600
                        || (requested != null && !validRequestId(requested))) {
                    emit(reply, id, unavailable("request", "request_invalid"));
                } else {
                    send(reply, id, text, requested);
                }
            } else if ("history".equals(operation) && message.length() == 3) {
                Object cursor = message.opt("since");
                if (!(cursor instanceof Integer || cursor instanceof Long) || ((Number) cursor).longValue() < 0) {
                    emit(reply, id, unavailable("request", "request_invalid"));
                } else {
                    history(reply, id, ((Number) cursor).longValue());
                }
            } else if ("ack".equals(operation) && message.length() == 3
                    && validRequestId(message.optString("request_id"))) {
                String pendingId = message.optString("request_id");
                if (configuring || sending.get() || !pendingId.equals(settings.getString(PREF_PENDING_ID, ""))
                        || !savedOrigin().equals(settings.getString(PREF_PENDING_ORIGIN, ""))
                        || !settings.getBoolean(PREF_PENDING_TERMINAL, false)) {
                    emit(reply, id, unavailable("request", "private_talk_ack_unverified"));
                } else if (clearPending()) {
                    emit(reply, id, new JSONObject().put("estado", "ACK").put("request_id", pendingId));
                } else {
                    emit(reply, id, unavailable("request", "private_talk_settings_unavailable"));
                }
            } else {
                emit(reply, id, unavailable("request", "request_invalid"));
            }
        } catch (JSONException invalid) {
            if (!id.isEmpty()) emit(reply, id, unavailable("request", "request_invalid"));
        }
    }

    private void configure(JavaScriptReplyProxy reply, String id) {
        if (configuring || sending.get()) {
            emit(reply, id, unavailable("request", "private_talk_busy"));
            return;
        }
        configuring = true;
        EditText input = new EditText(activity);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setText(savedOrigin());
        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle("Private Hexelion Talk")
                .setMessage("Enter the HTTPS Tailscale Serve origin you control. Private Talk messages will be sent to this address.")
                .setView(input)
                .setPositiveButton("Save", (ignored, which) -> {
                    String origin = input.getText().toString().trim();
                    if (!validOrigin(origin)) {
                        emit(reply, id, unavailable("connection", "private_talk_origin_invalid"));
                    } else if (!origin.equals(savedOrigin()) && settings.contains(PREF_PENDING_ID)) {
                        emit(reply, id, unavailable("request", "private_talk_previous_request_unresolved"));
                    } else if (settings.edit().putString(PREF_ORIGIN, origin).commit()) {
                        emit(reply, id, unavailable("authentication", "private_talk_auth_unverified"));
                    } else {
                        emit(reply, id, unavailable("connection", "private_talk_settings_unavailable"));
                    }
                })
                .setNeutralButton("Forget", (ignored, which) -> {
                    // The owner's explicit Forget decision also abandons unresolved local metadata.
                    // It does not remove or retry any server event.
                    boolean removed = settings.edit().remove(PREF_ORIGIN).remove(PREF_PENDING_ID)
                            .remove(PREF_PENDING_HASH).remove(PREF_PENDING_ORIGIN).remove(PREF_PENDING_TERMINAL)
                            .remove(PREF_PENDING_ACK).commit();
                    emit(reply, id, unavailable("connection", removed
                            ? "private_talk_serve_not_configured" : "private_talk_settings_unavailable"));
                })
                .setNegativeButton("Cancel", (ignored, which) ->
                        emit(reply, id, unavailable("request", "owner_cancelled")))
                .create();
        dialog.setOnCancelListener(ignored ->
                emit(reply, id, unavailable("request", "owner_cancelled")));
        dialog.setOnDismissListener(ignored -> configuring = false);
        dialog.show();
    }

    private static boolean validRequestId(String value) {
        return value != null && value.matches("app-[0-9a-f]{32}");
    }

    private static String requestHash(String origin, String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest((origin + "\n" + text).getBytes(StandardCharsets.UTF_8));
            StringBuilder result = new StringBuilder(64);
            for (byte b : digest) {
                result.append(Character.forDigit((b >>> 4) & 15, 16));
                result.append(Character.forDigit(b & 15, 16));
            }
            return result.toString();
        } catch (NoSuchAlgorithmException impossible) {
            throw new AssertionError(impossible);
        }
    }

    private static boolean pendingMatches(String prior, String priorOrigin, String priorHash,
                                          String origin, String fingerprint, String requested) {
        return prior.isEmpty() || (validRequestId(prior) && origin.equals(priorOrigin)
                && fingerprint.equals(priorHash) && (requested == null || prior.equals(requested)));
    }

    private boolean clearPending() {
        return settings.edit().remove(PREF_PENDING_ID).remove(PREF_PENDING_HASH)
                .remove(PREF_PENDING_ORIGIN).remove(PREF_PENDING_TERMINAL).remove(PREF_PENDING_ACK).commit();
    }

    private void send(JavaScriptReplyProxy reply, String id, String text, String requested) throws JSONException {
        String origin = savedOrigin();
        if (!validOrigin(origin)) {
            emit(reply, id, unavailable("connection", "private_talk_serve_not_configured"));
            return;
        }
        if (configuring || !sending.compareAndSet(false, true)) {
            emit(reply, id, unavailable("request", "private_talk_busy"));
            return;
        }
        String fingerprint = requestHash(origin, text);
        String prior = settings.getString(PREF_PENDING_ID, "");
        if (!pendingMatches(prior, settings.getString(PREF_PENDING_ORIGIN, ""),
                settings.getString(PREF_PENDING_HASH, ""), origin, fingerprint, requested)) {
            sending.set(false);
            emit(reply, id, unavailable("request", "private_talk_previous_request_unresolved"));
            return;
        }
        final String requestId = !prior.isEmpty() ? prior : requested != null ? requested
                : "app-" + UUID.randomUUID().toString().replace("-", "");
        final byte[] body = new JSONObject().put("texto", text).put("request_id", requestId)
                .toString().getBytes(StandardCharsets.UTF_8);
        if (body.length > MAX_BYTES) {
            sending.set(false);
            emit(reply, id, unavailable("request", "request_invalid"));
            return;
        }
        final boolean requiresAck = requested != null || settings.getBoolean(PREF_PENDING_ACK, false);
        if (prior.isEmpty() && !settings.edit().putString(PREF_PENDING_ID, requestId)
                .putString(PREF_PENDING_HASH, fingerprint).putString(PREF_PENDING_ORIGIN, origin)
                .putBoolean(PREF_PENDING_TERMINAL, false).putBoolean(PREF_PENDING_ACK, requiresAck).commit()) {
            sending.set(false);
            emit(reply, id, unavailable("request", "private_talk_settings_unavailable"));
            return;
        }
        if (!prior.isEmpty() && requiresAck && !settings.getBoolean(PREF_PENDING_ACK, false)
                && !settings.edit().putBoolean(PREF_PENDING_ACK, true).commit()) {
            sending.set(false);
            emit(reply, id, unavailable("request", "private_talk_settings_unavailable"));
            return;
        }
        new Thread(() -> {
            JSONObject result;
            try {
                result = request(origin, body, requestId);
                if (terminal(result)) {
                    // Legacy clients cannot ACK; explicit-id clients keep the slot until UI ACK.
                    boolean saved = !requiresAck ? clearPending()
                            : settings.edit().putBoolean(PREF_PENDING_TERMINAL, true).commit();
                    if (!saved) result = unavailable("request", "private_talk_settings_unavailable");
                }
            } catch (IOException unavailable) {
                result = unavailable("connection", "private_talk_network_unavailable");
            } catch (JSONException invalid) {
                result = unavailable("model", "private_talk_reply_invalid");
            } finally {
                sending.set(false);
            }
            if (origin.equals(savedOrigin())) emit(reply, id, result);
        }, "preceptoros-private-talk").start();
    }

    private static boolean terminal(JSONObject result) {
        if ("MEASURED".equals(result.optString("estado"))) return true;
        JSONObject turn = result.optJSONObject("turno");
        return "NO_DATA".equals(result.optString("estado")) && turn != null
                && "NO_ANSWER".equals(turn.optString("state")) && turn.optLong("n", 0) > 0;
    }

    private void history(JavaScriptReplyProxy reply, String id, long since) {
        String origin = savedOrigin();
        if (!validOrigin(origin)) {
            emit(reply, id, unavailable("connection", "private_talk_serve_not_configured"));
            return;
        }
        if (configuring || !sending.compareAndSet(false, true)) {
            emit(reply, id, unavailable("request", "private_talk_busy"));
            return;
        }
        new Thread(() -> {
            JSONObject result;
            try {
                result = readHistory(origin, since);
            } catch (IOException | JSONException failure) {
                result = unavailable("connection", "private_talk_history_unavailable");
            } finally {
                sending.set(false);
            }
            if (origin.equals(savedOrigin())) emit(reply, id, result);
        }, "preceptoros-private-history").start();
    }

    private static JSONObject readHistory(String origin, long since) throws IOException, JSONException {
        HttpsURLConnection connection = (HttpsURLConnection)
                new URL(origin + "/api/conversacion?desde=" + since).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(6000);
        connection.setReadTimeout(15000);
        connection.setRequestMethod("GET");
        connection.setUseCaches(false);
        connection.setRequestProperty("Origin", origin);
        connection.setRequestProperty("Accept", "application/json");
        try {
            int code = connection.getResponseCode();
            if (code == 401 || code == 403) return unavailable("authentication", "private_talk_owner_auth_required");
            if (code != 200) return unavailable("connection", "private_talk_history_unavailable");
            String type = connection.getContentType();
            if (type == null || !type.split(";", 2)[0].trim().equalsIgnoreCase("application/json"))
                return unavailable("connection", "private_talk_endpoint_unverified");
            JSONObject result;
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] block = new byte[4096];
                int size;
                while ((size = in.read(block)) != -1) {
                    if (bytes.size() + size > HISTORY_MAX_BYTES)
                        return unavailable("request", "private_talk_history_exceeds_budget");
                    bytes.write(block, 0, size);
                }
                result = new JSONObject(bytes.toString(StandardCharsets.UTF_8.name()));
            }
            if (!"preceptoros.multipreceptor/1".equals(result.optString("schema"))
                    || !"orquesta".equals(result.optString("thread"))
                    || !"MEASURED".equals(result.optString("state")))
                return unavailable("context", "private_talk_history_unverified");
            JSONArray rows = result.optJSONArray("messages");
            long last = result.optLong("last", -1);
            if (rows == null || rows.length() > 40 || last < since || result.optLong("hidden", -1) < 0)
                return unavailable("context", "private_talk_history_unverified");
            long previous = since;
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row == null || !(row.opt("n") instanceof Integer || row.opt("n") instanceof Long)
                        || !(row.opt("text") instanceof String) || !(row.opt("from") instanceof String))
                    return unavailable("context", "private_talk_history_unverified");
                long n = row.optLong("n", -1);
                if (n <= previous || n > last)
                    return unavailable("context", "private_talk_history_unverified");
                previous = n;
            }
            return result;
        } finally {
            connection.disconnect();
        }
    }

    private static JSONObject request(String origin, byte[] body, String requestId) throws IOException, JSONException {
        URL url = new URL(origin + "/api/hexelion/chat");
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(6000);
        connection.setReadTimeout(135000);
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setUseCaches(false);
        connection.setRequestProperty("Origin", origin);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setFixedLengthStreamingMode(body.length);
        try {
            try (OutputStream out = connection.getOutputStream()) { out.write(body); }
            int code = connection.getResponseCode();
            if (code >= 300 && code < 400)
                return unavailable("connection", "private_talk_redirect_refused");
            String type = connection.getContentType();
            if (type == null || !type.split(";", 2)[0].trim().equalsIgnoreCase("application/json")) {
                if (code == 401 || code == 403)
                    return unavailable("authentication", "private_talk_owner_auth_required");
                return unavailable("connection", "private_talk_endpoint_unverified");
            }
            try (InputStream in = code >= 200 && code < 300 ? connection.getInputStream() : connection.getErrorStream()) {
                if (in == null) return unavailable("connection", "private_talk_endpoint_unverified");
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] block = new byte[512];
                int size;
                while ((size = in.read(block)) != -1) {
                    if (bytes.size() + size > MAX_BYTES)
                        return unavailable("model", "private_talk_reply_invalid");
                    bytes.write(block, 0, size);
                }
                JSONObject result = new JSONObject(bytes.toString(StandardCharsets.UTF_8.name()));
                String cause = result.optString("causa");
                String stage = result.optString("stage");
                if ((code == 401 || code == 403) && !"authentication".equals(stage))
                    return unavailable("authentication", "private_talk_owner_auth_required");
                if (code == 202 && "PENDING".equals(result.optString("estado"))
                        && requestId.equals(result.optString("request_id"))) return result;
                if (code != 200 && "NO_DATA".equals(result.optString("estado"))
                        && cause.matches("[a-z0-9_]{1,96}")) {
                    if (!stage.matches("authentication|connection|model|context"))
                        stage = "request";
                    if (terminal(result)) return result;
                    return unavailable(stage, cause);
                }
                JSONObject answer = result.optJSONObject("respuesta");
                JSONObject measurement = answer == null ? null : answer.optJSONObject("maquina");
                if (code == 200 && "MEASURED".equals(result.optString("estado")) && answer != null
                        && "MEASURED".equals(answer.optString("estado"))
                        && "hexelion".equals(answer.optString("voz"))
                        && answer.optJSONArray("fuentes") != null
                        && answer.optJSONArray("fuentes").length() > 0
                        && measurement != null && measurement.optString("modelo").matches("[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,95}")
                        && measurement.optDouble("ms", 0) > 0
                        && !answer.optString("texto").trim().isEmpty()) return result;
                return unavailable("model", "private_talk_reply_invalid");
            }
        } finally {
            connection.disconnect();
        }
    }

    private void emit(JavaScriptReplyProxy reply, String id, JSONObject result) {
        activity.runOnUiThread(() -> {
            if (!activity.ownPageVerified()) return;
            try {
                reply.postMessage(new JSONObject().put("id", id).put("result", result).toString());
            } catch (JSONException | IllegalStateException expired) {
                // The page may have gone away while the network call was in flight.
            }
        });
    }

    private static JSONObject unavailable(String stage, String cause) {
        try {
            return new JSONObject().put("estado", "NO_DATA").put("stage", stage).put("causa", cause);
        } catch (JSONException impossible) {
            throw new AssertionError(impossible);
        }
    }
}
