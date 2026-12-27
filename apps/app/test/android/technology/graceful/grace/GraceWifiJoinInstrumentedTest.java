package technology.graceful.grace;

import org.junit.Test;
import static org.junit.Assert.assertEquals;

// spec/app/network.md, "Only the current OS result can complete or challenge the join"
public final class GraceWifiJoinInstrumentedTest {
 @Test public void aJoinedNetworkIsKeptWhenTheInternetHasNotAnswered() {
  assertEquals("connected", GraceWifiJoin.unvalidatedStatus(true));
  assertEquals("notConnected", GraceWifiJoin.unvalidatedStatus(false));
 }
}
