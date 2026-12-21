package technology.graceful.grace;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
public final class GracePowerInstrumentedTest {
 @Test public void anIdleAgentRestsBeforeItStops() {
  assertTrue(GracePower.keepsAgent(true, true, false, Long.MAX_VALUE));
  assertTrue(GracePower.keepsAgent(true, false, false, BuildConfig.AGENT_REST_MS - 1));
  assertFalse(GracePower.keepsAgent(true, false, false, BuildConfig.AGENT_REST_MS));
  assertTrue(GracePower.keepsAgent(false, false, false, Long.MAX_VALUE));
 }

 @Test public void liveWorkKeepsTheAgentUpToItsLimit() {
  assertTrue(GracePower.keepsAgent(true, false, true, BuildConfig.AGENT_REST_MS));
  assertTrue(GracePower.keepsAgent(true, false, true, BuildConfig.AGENT_WORK_MS - 1));
  assertFalse(GracePower.keepsAgent(true, false, true, BuildConfig.AGENT_WORK_MS));
 }
}
