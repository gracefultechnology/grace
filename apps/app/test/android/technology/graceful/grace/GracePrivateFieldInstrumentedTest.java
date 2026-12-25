package technology.graceful.grace;

import ai.eliza.plugins.browsersurface.ElizaSurfaceManagerPlugin;
import android.content.Intent;
import android.view.KeyCharacterMap;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.After;
import org.junit.AfterClass;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

// spec/app/browser.md, "The browser knows when a password or code box has focus, and each change of focus changes the page"
public final class GracePrivateFieldInstrumentedTest {
 private static final String PAGE = """
  <!doctype html><label>Email <input id="email" type="email" autocomplete="username"></label>
  <input id="password" type="password">
  <input id="new" autocomplete="new-password">
  <input id="code" autocomplete="one-time-code">
  <label for="labelled">Verification code</label><input id="labelled">
  <input id="pin" placeholder="PIN">
  <input id="postal" autocomplete="postal-code" placeholder="PIN code">
  <form><input id="card" placeholder="Card number"><input id="cvc" placeholder="Security code"></form>
  <form><input id="d1" maxlength="1"><input id="d2" maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"></form>
  <div id="shadow"></div><button id="button">Next</button>
  <iframe id="frame" srcdoc="<input id=inner type=password><input id=plain>"></iframe>
  <script>document.getElementById('shadow').attachShadow({ mode: 'open' }).innerHTML = '<input id="hidden" type="password"><input id="other">'</script>
  """;
 private final List<String> reported = Collections.synchronizedList(new ArrayList<>());
 private static MainActivity activity;
 private FrameLayout area;
 private WebView grace;
 private WebView website;
 private FrameLayout container;
 private GracePrivateField fields;

 private static final boolean UNSEEN = WebViewFeature.isFeatureSupported(WebViewFeature.JS_INJECTION_IN_FRAME_AND_WORLD);

 private static void attach(WebView web, WebViewCompat.WebMessageListener heard) {
  if (UNSEEN) {
   GracePrivateField.unseenByThePage(web, heard);
   return;
  }
  WebViewCompat.addWebMessageListener(web, GracePrivateField.CHANNEL, Set.of("*"), heard);
  WebViewCompat.addDocumentStartJavaScript(web, GracePrivateField.SCRIPT, Set.of("*"));
 }

 private static <T> T onMain(Callable<T> work) {
  var result = new AtomicReference<T>();
  InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
   try { result.set(work.call()); }
   catch (Exception failed) { throw new AssertionError(failed); }
  });
  return result.get();
 }

 @BeforeClass public static void openGrace() {
  var instrumentation = InstrumentationRegistry.getInstrumentation();
  activity = (MainActivity) instrumentation.startActivitySync(
   new Intent(instrumentation.getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
 }

 @AfterClass public static void closeGrace() {
  onMain(() -> { activity.finish(); return null; });
 }

 @Before public void openAWebsiteUnderGrace() throws Exception {
  onMain(() -> {
   area = new FrameLayout(activity);
   grace = new WebView(activity);
   area.addView(grace);
   activity.addContentView(area, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
   fields = new GracePrivateField(grace, (named, focused) -> reported.add(named.getString("id") + " " + focused),
    GracePrivateFieldInstrumentedTest::attach);
   website = new WebView(activity);
   website.getSettings().setJavaScriptEnabled(true);
   container = new FrameLayout(activity);
   container.addView(website);
   fields.expect(new JSObject().put("id", "tab-1"));
   area.addView(container);
   return null;
  });
  load(PAGE);
  onMain(website::requestFocus);
 }

 @After public void close() {
  onMain(() -> {
   ((ViewGroup) area.getParent()).removeView(area);
   website.destroy();
   grace.destroy();
   return null;
  });
 }

 private void load(String html) throws Exception {
  onMain(() -> { website.loadDataWithBaseURL("https://bank.example/", html, "text/html", "utf-8", null); return null; });
  waitFor("document.readyState === 'complete' && document.body.childElementCount > 0 && (!frames.length || frames[0].document.getElementById('inner') !== null)");
  assertTrue(answered().getBoolean("supported"));
 }

 private String run(WebView web, String script) throws Exception {
  var result = new CompletableFuture<String>();
  onMain(() -> { web.evaluateJavascript(script, result::complete); return null; });
  return result.get(10, TimeUnit.SECONDS);
 }

 private void waitFor(String condition) throws Exception {
  for (int tries = 0; tries < 100; tries++) {
   if (run(website, condition).equals("true")) return;
   Thread.sleep(100);
  }
  throw new AssertionError(condition + " in " + run(website, "JSON.stringify([document.hasFocus(), document.activeElement.id, document.activeElement.value])"));
 }

 private JSObject answered() throws Exception {
  var result = new CompletableFuture<JSObject>();
  onMain(() -> { fields.ask("tab-1", result::complete); return null; });
  return result.get(10, TimeUnit.SECONDS);
 }

 private void expectPrivate(String moment, boolean focused) throws Exception {
  for (int tries = 0; tries < 50; tries++) {
   if (answered().getBoolean("focused") == focused) return;
   Thread.sleep(100);
  }
  throw new AssertionError(moment + " should report " + focused + ", heard " + reported + ", website "
   + onMain(() -> website.hasFocus() + " " + website.hasWindowFocus()) + " " + run(website, "JSON.stringify([document.hasFocus(), document.activeElement.id])"));
 }

 private void focus(String id, boolean privately) throws Exception {
  run(website, "document.getElementById('" + id + "').focus()");
  waitFor("document.activeElement.id === '" + id + "'");
  expectPrivate(id, privately);
 }

 @Test public void onlyPasswordAndCodeBoxesArePrivate() throws Exception {
  for (String box : List.of("password", "new", "code", "labelled", "pin", "d1")) {
   focus(box, true);
   focus("button", false);
  }
  for (String box : List.of("email", "postal", "card", "cvc")) focus(box, false);
  assertEquals(12, reported.size());
  assertEquals("tab-1 true", reported.get(0));
  assertEquals("tab-1 false", reported.get(11));
 }

 @Test public void aSignInCodeBoxIsPrivateByItsWordingAndOtherCodesAreNot() throws Exception {
  var codes = List.of("aria-label='Security code'", "aria-label='Enter the security code we sent to your phone'",
   "aria-label='Enter your login code'", "name=smsCode placeholder='6-digit code'", "aria-label='Temporary identification code'",
   "aria-label='Enter the code we texted you'", "name=verificationcode", "name=otp1", "aria-label='Authorization code'",
   "aria-label='Security code digit 1'");
  var others = List.of("aria-label='Promo code'", "name=promoCode placeholder='Enter code'", "aria-label='5-digit ZIP code'",
   "name=zip placeholder='5-digit code'", "aria-label='Country code'", "name=cvc aria-label='Security code'");
  var page = new StringBuilder("<button id=button>Next</button>");
  for (int at = 0; at < codes.size(); at++) page.append("<form><input id=code").append(at).append(' ').append(codes.get(at)).append("></form>");
  for (int at = 0; at < others.size(); at++) page.append("<form><input id=other").append(at).append(' ').append(others.get(at)).append("></form>");
  page.append("<form><input id=first aria-label='Security code digit 1'><input aria-label='Security code digit 2'></form>")
   .append("<form><input aria-label='Card number'><input aria-label='Expiration date'><input id=back aria-label='3-digit security code'></form>");
  load(page.toString());
  waitFor("document.getElementById('back') !== null");
  var wrong = new ArrayList<String>();
  for (int at = 0; at < codes.size(); at++) if (!privately("code" + at)) wrong.add(codes.get(at));
  for (int at = 0; at < others.size(); at++) if (privately("other" + at)) wrong.add(others.get(at));
  if (!privately("first")) wrong.add("split security code");
  if (privately("back")) wrong.add("card security code");
  assertEquals(List.of(), wrong);
 }

 private boolean privately(String id) throws Exception {
  focus("button", false);
  run(website, "document.getElementById('" + id + "').focus()");
  waitFor("document.activeElement.id === '" + id + "'");
  return answered().getBoolean("focused");
 }

 @Test public void aBoxStaysPrivateWhileSheTypesShowsHerPasswordOrMovesToTheNextDigit() throws Exception {
  focus("password", true);
  for (int tries = 0; tries < 20 && run(website, "document.getElementById('password').value").equals("\"\""); tries++) {
   onMain(() -> {
    for (var key : KeyCharacterMap.load(KeyCharacterMap.VIRTUAL_KEYBOARD).getEvents("abc".toCharArray())) website.dispatchKeyEvent(key);
    return null;
   });
   Thread.sleep(500);
  }
  waitFor("document.getElementById('password').value === 'abc'");
  run(website, "document.getElementById('password').type = 'text'");
  assertTrue(answered().getBoolean("focused"));
  focus("d1", true);
  focus("d2", true);
  assertEquals(List.of("tab-1 true"), reported);
  assertEquals(1, answered().getInt("changes"));
 }

 @Test public void aWebsiteCannotReachWhatGraceHears() throws Exception {
  assumeTrue(UNSEEN);
  assertEquals("\"undefined\"", run(website, "typeof window." + GracePrivateField.CHANNEL));
 }

 @Test public void aWebViewThatCannotHideTheReporterIsNeverRead() throws Exception {
  assumeTrue(!UNSEEN);
  onMain(() -> {
   var strict = new GracePrivateField(grace, (named, focused) -> reported.add("strict"));
   var other = new FrameLayout(activity);
   other.addView(new WebView(activity));
   strict.expect(new JSObject().put("id", "tab-2"));
   area.addView(other);
   strict.ask("tab-2", answer -> reported.add(answer.optBoolean("supported") + " " + answer.optBoolean("focused")));
   return null;
  });
  assertEquals("false true", reported.get(reported.size() - 1));
 }

 @Test public void boxesInsideShadowRootsAndFramesArePrivate() throws Exception {
  run(website, "document.getElementById('shadow').shadowRoot.getElementById('hidden').focus()");
  expectPrivate("a shadow root", true);
  run(website, "document.getElementById('shadow').shadowRoot.getElementById('other').focus()");
  expectPrivate("a plain box in the same shadow root", false);
  run(website, "frames[0].document.getElementById('inner').focus()");
  expectPrivate("a frame", true);
  run(website, "frames[0].document.getElementById('plain').focus()");
  expectPrivate("a plain box in the frame", false);
  run(website, "frames[0].document.getElementById('inner').focus()");
  expectPrivate("a frame again", true);
  run(website, "document.getElementById('frame').remove()");
  expectPrivate("a removed frame", false);
 }

 @Test public void leavingTheBoxOrTheWebsiteEndsIt() throws Exception {
  focus("password", true);
  run(website, "document.activeElement.blur()");
  expectPrivate("a blur", false);
  focus("password", true);
  onMain(() -> { grace.setFocusableInTouchMode(true); return grace.requestFocus(); });
  assertTrue(onMain(grace::hasFocus));
  expectPrivate("Grace's own window", false);
  assertEquals("\"password\"", run(website, "document.activeElement.id"));
  onMain(website::requestFocus);
  focus("password", true);
  run(website, "document.getElementById('password').remove()");
  expectPrivate("a removed box", false);
  focus("code", true);
  load("<p id=done>Signed in</p>");
  expectPrivate("the next page", false);
  load("<input id=auto type=password autofocus>");
  expectPrivate("an autofocused box", true);
  onMain(() -> { area.removeView(container); return null; });
  assertEquals("tab-1 false", reported.get(reported.size() - 1));
  assertFalse(answered().getBoolean("supported"));
 }

 @Test public void anAutofocusedBoxIsNotPrivateUntilTheWebsiteHasFocus() throws Exception {
  onMain(() -> { grace.setFocusableInTouchMode(true); return grace.requestFocus(); });
  load("<input id=auto type=password autofocus>");
  expectPrivate("an autofocused box behind Grace", false);
  assertTrue(reported.isEmpty());
 }

 @Test public void graceReportsTheWebsiteThatTheRealBrowserOpens() throws Exception {
  var bridge = activity.getBridge();
  var surfaces = (ElizaSurfaceManagerPlugin) bridge.getPlugin("ElizaSurfaceManager").getInstance();
  var privacy = (PrivateViewPlugin) bridge.getPlugin("GracePrivateView").getInstance();
  SignedInTablet.done(privacy::expectWebsite, new JSObject().put("id", "unopened"));
  assertFalse(SignedInTablet.done(privacy::websiteField, new JSObject().put("id", "unopened")).getBoolean("supported"));
  var host = onMain(() -> {
   View above = bridge.getWebView();
   while (!(above instanceof FrameLayout)) above = (View) above.getParent();
   return (FrameLayout) above;
  });
  var real = onMain(() -> new GracePrivateField(bridge.getWebView(), (website, focused) -> reported.add("real " + focused), GracePrivateFieldInstrumentedTest::attach));
  Callable<JSObject> named = () -> new JSObject().put("owner", "private-field-test").put("session", "one").put("epoch", 1).put("id", "real-tab");
  SignedInTablet.done(surfaces::reconcileOwner, named.call().put("desiredIds", new JSArray()));
  try {
   onMain(() -> { real.expect(named.call()); return null; });
   SignedInTablet.done(surfaces::createSurface, named.call().put("process", "isolated").put("storage", "isolated").put("layer", "below-host")
    .put("url", "about:blank"));
   SignedInTablet.done(surfaces::setBounds, named.call().put("x", 0).put("y", 0).put("width", 400).put("height", 300)
    .put("outerClip", new JSObject().put("x", 0).put("y", 0).put("width", 400).put("height", 300)
     .put("cornerRadii", new JSObject().put("topLeft", 0).put("topRight", 0).put("bottomRight", 0).put("bottomLeft", 0))));
   SignedInTablet.done(surfaces::presentSurface, named.call());
   InstrumentationRegistry.getInstrumentation().waitForIdleSync();
   WebView opened = onMain(() -> {
    for (int at = 0; at < host.getChildCount(); at++)
     if (host.getChildAt(at) instanceof ViewGroup group && group.getChildAt(0) instanceof WebView web && web != bridge.getWebView() && group != area) return web;
    return null;
   });
   assertNotNull(opened);
   onMain(() -> {
    opened.loadDataWithBaseURL("http://127.0.0.1/", "<input id=box type=password><input id=plain>", "text/html", "utf-8", null);
    return opened.requestFocus();
   });
   for (String box : List.of("box", "plain")) {
    for (int tries = 0; tries < 100 && !run(opened, "document.getElementById('" + box + "')?.focus() === undefined && document.activeElement.id === '" + box + "'").equals("true"); tries++) Thread.sleep(100);
    JSObject answer = null;
    for (int tries = 0; tries < 50; tries++) {
     var asked = new CompletableFuture<JSObject>();
     onMain(() -> { real.ask("real-tab", asked::complete); return null; });
     answer = asked.get(10, TimeUnit.SECONDS);
     if (answer.getBoolean("supported") && answer.getBoolean("focused") == box.equals("box")) break;
     Thread.sleep(100);
    }
    assertTrue(answer.getBoolean("supported"));
    assertEquals(box.equals("box"), answer.getBoolean("focused"));
   }
  } finally {
   SignedInTablet.done(surfaces::destroySurface, named.call());
  }
 }
}
