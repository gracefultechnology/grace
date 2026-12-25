package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import android.app.Application;

public final class GraceApplication extends Application {
 // spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
 final GracePower power = new GracePower();

 @Override public void onCreate() {
  super.onCreate();
  power.observe(this);
  PasswordVaultAccess.setAdmission(GracePasswordsOwner::admitted);
  PasswordVaultAccess.installDeviceUnlockedCustody(this);
  GraceDeviceOwner.installAutoLock(this);
  GraceDeviceLeaseJob.schedule(this);
  GraceReminderRefreshJob.schedule(this);
  GraceUpdaterPlugin.configureAndSchedule(this);
 }
}
