package technology.graceful.grace;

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
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Locale;
import java.util.function.Consumer;

final class GraceDeviceVoice {
 private static final String GOOGLE_TTS = "com.google.android.tts";
 private final Handler main = new Handler(Looper.getMainLooper());
 private TextToSpeech tts;
 private boolean ttsReady;
 private boolean ttsSettled;
 private final ArrayList<PluginCall> waiting = new ArrayList<>();
 private PluginCall speaking;
 private String speakingId;
 private int nextId;
 private SpeechRecognizer recognizer;
 private boolean listening;
 private boolean recognizing;
 private final Context context;
 private final Consumer<String> heard;

 GraceDeviceVoice(Context context, Consumer<String> heard) {
  this.context = context;
  this.heard = heard;
  boolean google = installed(GOOGLE_TTS);
  TextToSpeech.OnInitListener ready = status -> main.post(() -> {
   ttsReady = status == TextToSpeech.SUCCESS && chooseVoice();
   ttsSettled = true;
   for (PluginCall call : waiting) call.resolve(report());
   waiting.clear();
  });
  tts = google ? new TextToSpeech(context, ready, GOOGLE_TTS) : new TextToSpeech(context, ready);
  tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
   @Override public void onStart(String id) {}
   @Override public void onDone(String id) { main.post(() -> settle(id, true)); }
   @Override public void onError(String id) { main.post(() -> settle(id, false)); }
   @Override public void onStop(String id, boolean interrupted) { main.post(() -> settle(id, false)); }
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
    .filter(v -> Locale.US.equals(v.getLocale()) || ("en".equals(v.getLocale().getLanguage()) && "US".equals(v.getLocale().getCountry())))
    .filter(v -> !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
    .sorted(Comparator.comparing((Voice v) -> v.isNetworkConnectionRequired()).thenComparing(v -> -v.getQuality()).thenComparing(Voice::getLatency))
    .findFirst();
   if (best.isPresent() && tts.setVoice(best.get()) == TextToSpeech.SUCCESS) return true;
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

 private void settle(String id, boolean done) {
  if (speaking == null || !id.equals(speakingId)) return;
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
  String text = call.getString("text", "");
  float rate = call.getFloat("rate", 1f);
  float volume = call.getFloat("volume", 1f);
  main.post(() -> {
   if (!ttsReady || text.isEmpty()) {
    var result = new JSObject();
    result.put("done", false);
    call.resolve(result);
    return;
   }
   halt();
   if (speakingId != null) settle(speakingId, false);
   speakingId = "line-" + (++nextId);
   speaking = call;
   var params = new Bundle();
   params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
   tts.setSpeechRate(rate);
   if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, speakingId) != TextToSpeech.SUCCESS) settle(speakingId, false);
  });
 }

 void stop(PluginCall call) {
  main.post(() -> {
   if (tts != null) tts.stop();
   if (speakingId != null) settle(speakingId, false);
   call.resolve();
  });
 }

 void listen(PluginCall call) {
  main.post(() -> {
   listening = true;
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

 private void halt() {
  listening = false;
  recognizing = false;
  if (recognizer != null) recognizer.cancel();
 }

 private void recognize() {
  if (!listening || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) return;
  if (recognizer == null) {
   recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
   recognizer.setRecognitionListener(new RecognitionListener() {
    @Override public void onReadyForSpeech(Bundle params) {}
    @Override public void onBeginningOfSpeech() {}
    @Override public void onRmsChanged(float rms) {}
    @Override public void onBufferReceived(byte[] buffer) {}
    @Override public void onEndOfSpeech() {}
    @Override public void onPartialResults(Bundle partial) {}
    @Override public void onEvent(int type, Bundle params) {}
    @Override public void onResults(Bundle results) {
     recognizing = false;
     deliver(results);
     main.post(GraceDeviceVoice.this::recognize);
    }
    @Override public void onSegmentResults(Bundle segment) { deliver(segment); }
    @Override public void onEndOfSegmentedSession() {
     recognizing = false;
     main.post(GraceDeviceVoice.this::recognize);
    }
    @Override public void onError(int error) {
     recognizing = false;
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
  intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
  intent.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS);
  intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60_000);
  recognizing = true;
  recognizer.startListening(intent);
 }

 private void deliver(Bundle results) {
  var words = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  if (listening && words != null && !words.isEmpty() && !words.get(0).isBlank()) heard.accept(words.get(0));
 }

 void destroy() {
  main.removeCallbacksAndMessages(null);
  if (recognizer != null) recognizer.destroy();
  if (tts != null) tts.shutdown();
 }
}
