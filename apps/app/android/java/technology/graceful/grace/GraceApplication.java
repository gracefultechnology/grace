package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import android.app.Application;

public final class GraceApplication extends Application {
 final GracePower power = new GracePower();

 @Override public void onCreate() {
  super.onCreate();
  power.observe(this);
  PasswordVaultAccess.setAdmission(GracePasswordsOwner::admitted);
  PasswordVaultAccess.installDeviceUnlockedCustody(this);
  GraceDeviceLeaseJob.schedule(this);
  GraceUpdaterPlugin.configureAndSchedule(this);
 }
}
