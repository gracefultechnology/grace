package technology.graceful.grace;

import android.content.Intent;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;

final class GraceOnScreen {
 private GraceOnScreen() {}

 static MainActivity open() {
  var instrumentation = InstrumentationRegistry.getInstrumentation();
  var fresh = new Intent(instrumentation.getTargetContext(), MainActivity.class)
   .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
  for (int tries = 0; tries < 3; tries++) {
   var activity = (MainActivity) instrumentation.startActivitySync(fresh);
   SystemClock.sleep(1_000);
   if (!activity.isFinishing() && !activity.isDestroyed()) return activity;
  }
  throw new AssertionError("Android closed Grace each time she was opened");
 }
}
