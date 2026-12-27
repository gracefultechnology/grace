package technology.graceful.grace;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

// spec/app/wake.md, "A busy microphone or a loading detector is temporary, and Grace tries again"
public final class GraceWakeRetryInstrumentedTest {
 @Test public void eachRetryWaitsLongerUntilTheLimit() {
  assertEquals(-1, GraceWakePlugin.retryDelay(0));
  assertEquals(BuildConfig.WAKE_RETRY_MS, GraceWakePlugin.retryDelay(1));
  for (int failures = 2; failures <= BuildConfig.WAKE_RETRY_LIMIT; failures++)
   assertTrue(GraceWakePlugin.retryDelay(failures) > GraceWakePlugin.retryDelay(failures - 1));
  assertEquals(-1, GraceWakePlugin.retryDelay(BuildConfig.WAKE_RETRY_LIMIT + 1));
 }
}
