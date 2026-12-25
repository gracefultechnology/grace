package technology.graceful.grace;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
public final class GraceFilePickerInstrumentedTest {
 private static final int REQUEST = 77;
 private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();

 private static boolean hidden(MainActivity activity) {
  return ((PrivateViewPlugin) activity.getBridge().getPlugin("GracePrivateView").getInstance()).isProtectedViewActive();
 }

 @Test public void theFilePickerIsProtectedFromTheAskUntilItCloses() throws Exception {
  var pickers = new IntentFilter(Intent.ACTION_OPEN_DOCUMENT);
  pickers.addDataType("*/*");
  var picker = instrumentation.addMonitor(pickers, new Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null), true);
  var target = instrumentation.getTargetContext();
  var activity = (MainActivity) instrumentation.startActivitySync(new Intent(target, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  try {
   var asked = new boolean[2];
   instrumentation.runOnMainSync(() -> {
    asked[0] = hidden(activity);
    activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), REQUEST, null);
    asked[1] = hidden(activity);
   });
   assertFalse(asked[0]);
   assertTrue(asked[1]);
   assertTrue(instrumentation.checkMonitorHit(picker, 1));
   long deadline = SystemClock.elapsedRealtime() + 5_000;
   while (hidden(activity) && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(50);
   assertFalse(hidden(activity));
  } finally {
   instrumentation.removeMonitor(picker);
   instrumentation.runOnMainSync(activity::finish);
  }
 }

 @Test public void anotherAppInFrontOfGraceIsProtectedUntilSheReturns() {
  var target = instrumentation.getTargetContext();
  var activity = (MainActivity) instrumentation.startActivitySync(new Intent(target, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  try {
   var seen = new boolean[2];
   instrumentation.runOnMainSync(() -> {
    instrumentation.callActivityOnPause(activity);
    seen[0] = hidden(activity);
    instrumentation.callActivityOnResume(activity);
    seen[1] = hidden(activity);
   });
   assertTrue(seen[0]);
   assertFalse(seen[1]);
  } finally {
   instrumentation.runOnMainSync(activity::finish);
  }
 }
}
