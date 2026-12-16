package technology.graceful.grace;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

final class GraceDeviceVoice {
 interface Events {
  void heard(String words);
  void sentence(int index);
  void capturing(boolean on);
  void spelled(int count, String kind);
  void level(float level);
  void partial(String words);
 }

 private static final String TAG = "GraceVoice";
 private static final String GOOGLE_TTS = "com.google.android.tts";
 private static final long SENTENCE_GAP_MS = 650;
 private static final long LEVEL_EVERY_MS = 80;
 private long levelAt;
 private String lastPartial = "";
 private final Handler main = new Handler(Looper.getMainLooper());
 private final Context context;
 private final Events events;
 private final ArrayList<PluginCall> waiting = new ArrayList<>();
 private TextToSpeech tts;
 private boolean ttsReady;
 private boolean ttsSettled;
 private PluginCall speaking;
 private String speakingId;
 private int lastSentence;
 private int nextId;
 private SpeechRecognizer recognizer;
 private boolean listening;
 private boolean recognizing;
 private boolean capturing;
 private boolean spelling;
 private final GraceSpelledPassword spelled = new GraceSpelledPassword();

 GraceDeviceVoice(Context context, Events events) {
  this.context = context;
  this.events = events;
  TextToSpeech.OnInitListener ready = status -> main.post(() -> {
   ttsReady = status == TextToSpeech.SUCCESS && chooseVoice();
   ttsSettled = true;
   Log.i(TAG, "tts ready=" + ttsReady);
   for (PluginCall call : waiting) call.resolve(report());
   waiting.clear();
  });
  tts = installed(GOOGLE_TTS) ? new TextToSpeech(context, ready, GOOGLE_TTS) : new TextToSpeech(context, ready);
  tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
   @Override public void onStart(String id) { main.post(() -> started(id)); }
   @Override public void onDone(String id) { main.post(() -> { if (id.equals(speakingId + ":" + lastSentence)) settle(true); }); }
   @Override public void onError(String id) { main.post(() -> { if (id.startsWith(speakingId + ":")) settle(false); }); }
   @Override public void onStop(String id, boolean interrupted) { main.post(() -> { if (id.startsWith(speakingId + ":")) settle(false); }); }
  });
 }

 private boolean installed(String pkg) {
  try {
   context.getPackageManager().getPackageInfo(pkg, 0);
   return true;
  } catch (Exception missing) {
   return false;
  }
 }

 private boolean chooseVoice() {
  var voices = tts.getVoices();
  if (voices != null) {
   var best = voices.stream()
    .filter(v -> "en".equals(v.getLocale().getLanguage()) && "US".equals(v.getLocale().getCountry()))
    .filter(v -> !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
    .sorted(Comparator.comparing((Voice v) -> v.isNetworkConnectionRequired()).thenComparing(v -> -v.getQuality()).thenComparing(Voice::getLatency))
    .findFirst();
   if (best.isPresent() && tts.setVoice(best.get()) == TextToSpeech.SUCCESS) {
    Log.i(TAG, "tts voice " + best.get().getName());
    return true;
   }
  }
  int set = tts.setLanguage(Locale.US);
  return set != TextToSpeech.LANG_MISSING_DATA && set != TextToSpeech.LANG_NOT_SUPPORTED;
 }

 private JSObject report() {
  var result = new JSObject();
  result.put("speaks", ttsReady);
  result.put("hears", SpeechRecognizer.isOnDeviceRecognitionAvailable(context));
  return result;
 }

 private void started(String id) {
  if (speakingId == null || !id.startsWith(speakingId + ":")) return;
  String part = id.substring(speakingId.length() + 1);
  if (part.startsWith("gap")) return;
  try {
   events.sentence(Integer.parseInt(part));
  } catch (NumberFormatException ignored) {
   Log.w(TAG, "unknown utterance " + id);
  }
 }

 private void settle(boolean done) {
  if (speaking == null) return;
  var call = speaking;
  speaking = null;
  speakingId = null;
  var result = new JSObject();
  result.put("done", done);
  call.resolve(result);
 }

 void status(PluginCall call) {
  main.post(() -> {
   if (ttsSettled) call.resolve(report());
   else waiting.add(call);
  });
 }

 void speak(PluginCall call) {
  JSArray given = call.getArray("sentences", new JSArray());
  List<String> parts = new ArrayList<>();
  try {
   for (Object part : given.toList()) if (part instanceof String text && !text.isBlank()) parts.add(text);
  } catch (org.json.JSONException malformed) {
   parts.clear();
  }
  float rate = call.getFloat("rate", 1f);
  float volume = call.getFloat("volume", 1f);
  main.post(() -> say(parts, rate, volume, call));
 }

 void clearSpelled(PluginCall call) {
  main.post(() -> {
   spelled.clear();
   events.spelled(0, "STARTED_OVER");
   call.resolve();
  });
 }

 String heldSpelled() {
  return spelled.held();
 }

 private void say(List<String> parts, float rate, float volume, PluginCall call) {
  halt();
  settle(false);
  if (!ttsReady || parts.isEmpty()) {
   var result = new JSObject();
   result.put("done", false);
   call.resolve(result);
   return;
  }
  speakingId = "line-" + (++nextId);
  speaking = call;
  lastSentence = parts.size() - 1;
  var params = new Bundle();
  params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
  tts.setSpeechRate(rate);
  for (int i = 0; i < parts.size(); i++) {
   if (i > 0) tts.playSilentUtterance(SENTENCE_GAP_MS, TextToSpeech.QUEUE_ADD, speakingId + ":gap" + i);
   int queued = tts.speak(parts.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, params, speakingId + ":" + i);
   if (queued != TextToSpeech.SUCCESS) {
    Log.w(TAG, "tts refused sentence " + i);
    settle(false);
    return;
   }
  }
 }

 void stop(PluginCall call) {
  main.post(() -> {
   if (tts != null) tts.stop();
   settle(false);
   call.resolve();
  });
 }

 void listen(PluginCall call) {
  boolean spell = Boolean.TRUE.equals(call.getBoolean("spell", false));
  main.post(() -> {
   listening = true;
   spelling = spell;
   if (!recognizing) recognize();
   call.resolve();
  });
 }

 void stopListening(PluginCall call) {
  main.post(() -> {
   halt();
   call.resolve();
  });
 }

 private void capture(boolean on) {
  if (capturing == on) return;
  capturing = on;
  Log.i(TAG, "capturing=" + on);
  events.capturing(on);
 }

 private void halt() {
  lastPartial = "";
  listening = false;
  recognizing = false;
  if (recognizer != null) recognizer.cancel();
  capture(false);
 }

 private void deliver(String how, Bundle results) {
  var words = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  String said = words == null || words.isEmpty() || words.get(0).isBlank() ? lastPartial : words.get(0);
  lastPartial = "";
  if (spelling) {
   if (!said.isBlank()) Log.i(TAG, how + " while spelling, " + said.length() + " characters heard, listening=" + listening);
   if (!listening || said.isBlank()) return;
   int before = spelled.length();
   var kind = spelled.hear(said);
   Log.i(TAG, "spelling " + kind.name() + ", held " + before + " -> " + spelled.length() + (spelled.refusal().isEmpty() ? "" : ", " + spelled.refusal()));
   if (kind != GraceSpelledPassword.Kind.UNCHANGED) events.spelled(spelled.length(), kind.name());
   return;
  }
  if (!said.isBlank()) Log.i(TAG, how + " \"" + said + "\" digits=" + said.replaceAll("\\D", "") + " listening=" + listening);
  if (listening && !said.isBlank()) events.heard(said);
 }

 private void recognize() {
  if (!listening) return;
  if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
   Log.w(TAG, "no on-device recognition");
   return;
  }
  if (recognizer == null) {
   recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
   recognizer.setRecognitionListener(new RecognitionListener() {
    @Override public void onReadyForSpeech(Bundle params) {
     Log.i(TAG, "ready for speech");
     if (listening) capture(true);
    }
    @Override public void onBeginningOfSpeech() {}
    @Override public void onRmsChanged(float rms) {
     long now = android.os.SystemClock.uptimeMillis();
     if (!listening || now - levelAt < LEVEL_EVERY_MS) return;
     levelAt = now;
     events.level(Math.max(0f, Math.min(1f, (rms + 2f) / 12f)));
    }
    @Override public void onBufferReceived(byte[] buffer) {}
    @Override public void onEndOfSpeech() {}
    @Override public void onPartialResults(Bundle partial) {
     var words = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
     if (spelling) return;
     if (listening && words != null && !words.isEmpty() && !words.get(0).isBlank()) {
      lastPartial = words.get(0);
      events.partial(lastPartial);
     }
    }
    @Override public void onEvent(int type, Bundle params) {}
    @Override public void onResults(Bundle results) {
     recognizing = false;
     capture(false);
     deliver("results", results);
     main.post(GraceDeviceVoice.this::recognize);
    }
    @Override public void onSegmentResults(Bundle segment) { deliver("segment", segment); }
    @Override public void onEndOfSegmentedSession() {
     Log.i(TAG, "segmented session ended");
     recognizing = false;
     capture(false);
     main.post(GraceDeviceVoice.this::recognize);
    }
    @Override public void onError(int error) {
     Log.i(TAG, "recognizer error " + error);
     recognizing = false;
     capture(false);
     if (!spelling && listening && !lastPartial.isBlank()) {
      Log.i(TAG, "keeping what was heard before the error");
      events.heard(lastPartial);
     }
     lastPartial = "";
     if (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE || error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
      listening = false;
      return;
     }
     boolean busy = error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT || error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED;
     if (busy && recognizer != null) {
      recognizer.destroy();
      recognizer = null;
     }
     main.postDelayed(GraceDeviceVoice.this::recognize, busy ? 400 : 50);
    }
   });
  }
  var intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
  intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
  intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
  intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
  intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
  intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
  intent.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS);
  intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60_000);
  recognizing = true;
  Log.i(TAG, "start listening");
  recognizer.startListening(intent);
 }

 void destroy() {
  main.removeCallbacksAndMessages(null);
  spelled.clear();
  if (recognizer != null) recognizer.destroy();
  if (tts != null) tts.shutdown();
 }
}
