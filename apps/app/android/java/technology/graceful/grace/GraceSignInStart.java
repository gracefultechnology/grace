package technology.graceful.grace;

import android.net.Uri;

final class GraceSignInStart {
 private GraceSignInStart() {}

 static Uri onCloud(Uri request, String cloudOrigin) {
  String challenge = request.getQueryParameter("device_challenge"), state = request.getQueryParameter("device_state");
  if (challenge == null || state == null) throw new IllegalArgumentException("The tablet's sign-in request is incomplete");
  return Uri.parse(cloudOrigin).buildUpon().path("/api/auth/google/start").clearQuery()
      .appendQueryParameter("device_challenge", challenge).appendQueryParameter("device_state", state).build();
 }
}
