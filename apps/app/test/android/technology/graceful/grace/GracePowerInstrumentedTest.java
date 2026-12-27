package technology.graceful.grace;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
public final class GracePowerInstrumentedTest {
 @Test public void anIdleAgentRestsBeforeItStops() {
  assertTrue(GracePower.keepsAgent(true, true, Long.MAX_VALUE));
  assertTrue(GracePower.keepsAgent(true, false, BuildConfig.AGENT_REST_MS - 1));
  assertFalse(GracePower.keepsAgent(true, false, BuildConfig.AGENT_REST_MS));
  assertTrue(GracePower.keepsAgent(false, false, Long.MAX_VALUE));
 }
}
