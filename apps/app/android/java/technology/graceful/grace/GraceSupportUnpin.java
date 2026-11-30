// spec/app/shell.md, "Support with the tablet in hand can unpin Grace until she next starts"
package technology.graceful.grace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class GraceSupportUnpin extends BroadcastReceiver {
 @Override public void onReceive(Context context, Intent intent) { GraceDeviceOwner.holdForSupport(context); }
}
