// spec/app/setup.md, "Subscription actions belong to the Grace account that is signed in"; spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
package technology.graceful.grace;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

abstract class GraceBackgroundJob extends JobService {
 private final Handler main = new Handler(Looper.getMainLooper());
 private final ExecutorService worker = Executors.newSingleThreadExecutor();
 private JobParameters running;
 private Future<?> task;

 abstract void work(Context context) throws Exception;

 static void schedule(Context context, Class<? extends GraceBackgroundJob> job, int id, long everyMs) {
  JobScheduler scheduler = context.getSystemService(JobScheduler.class);
  if (scheduler == null || scheduler.getPendingJob(id) != null) return;
  scheduler.schedule(new JobInfo.Builder(id, new ComponentName(context, job))
    .setPersisted(true)
    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
    .setPeriodic(everyMs)
    .build());
 }

 @Override public boolean onStartJob(JobParameters params) {
  running = params;
  task = worker.submit(() -> {
   boolean retry = false;
   try { work(getApplicationContext()); }
   catch (Exception unavailable) { retry = true; }
   boolean needsRetry = retry;
   main.post(() -> {
    if (running != params) return;
    running = null;
    task = null;
    jobFinished(params, needsRetry);
   });
  });
  return true;
 }

 @Override public boolean onStopJob(JobParameters params) {
  if (running == null || running.getJobId() != params.getJobId()) return false;
  running = null;
  if (task != null) task.cancel(true);
  task = null;
  return true;
 }

 @Override public void onDestroy() {
  running = null;
  worker.shutdownNow();
  super.onDestroy();
 }
}
