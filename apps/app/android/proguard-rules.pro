-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }
-keep @interface com.getcapacitor.NativePlugin { *; }
-keep class com.k2fsa.sherpa.onnx.** { *; }
-keep class ai.eliza.os.launcherupdate.LauncherUpdateWorker { *; }
-keep class ai.eliza.os.launcherupdate.LauncherUpdateBootReceiver { *; }
-keep class ai.eliza.os.launcherupdate.UpdateStatusReceiver { *; }
-keep class technology.graceful.grace.GraceChromeWebView { *; }
-keep class technology.graceful.grace.GraceDeviceOwner { *; }
-keep class technology.graceful.grace.GraceSupportUnpin { *; }
-keep class technology.graceful.grace.GraceDeviceLeaseJob { *; }
-keep class technology.graceful.grace.GraceAgentService { *; }
-keep class technology.graceful.grace.GraceScreenCapturePlugin { *; }
-keep class technology.graceful.grace.GraceAttestation { *; }
-keepclassmembers class technology.graceful.grace.** {
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}
