// spec/app/browser.md, "The browser knows when a password or code box has focus, and each change of focus changes the page"
package technology.graceful.grace;

import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

final class GracePrivateField implements ViewGroup.OnHierarchyChangeListener {
 private static final long ANSWER_MS = 5000L;
 static final String CHANNEL = "__gracePrivateField";
 private static final String WORLD = "grace-private-field-v1";

 static final String SCRIPT = """
  (() => {
   'use strict';
   const channel = globalThis.__gracePrivateField;
   if (!channel || typeof channel.postMessage !== 'function') return;
   const page = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
   const send = message => { try { channel.postMessage(JSON.stringify({ page, ...message })); } catch { } };
   const plain = ['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'range', 'color', 'file', 'hidden'];
   const cardWords = /\\b(?:card\\s*(?:number|no)|credit\\s+card|debit\\s+card|cvv2?|cvc|csc|expir(?:y|ation)\\s*(?:date)?|cc\\s*(?:num|number|exp))\\b/i;
   const passwordWords = /\\b(?:pass\\s*(?:word|phrase)|pwd|security\\s+answer)\\b/i;
   const codeWords = /\\b(?:one\\s*time\\s*(?:pass)?code|t?otp\\d*|2fa|mfa|passcode|(?:verification|security|auth(?:entication|orization)?|identification|log\\s*in|sign\\s*in|sms|text|email)\\s*code)\\b/i;
   const anyCodeWords = /\\b(?:\\d\\s*digit|enter(?:\\s+(?:your|the))?)\\s+code\\b/i;
   const shopWords = /\\b(?:promo|coupon|discount|gift|voucher|referral)/i;
   const editable = 'input,textarea,[contenteditable]';
   const passwords = new WeakSet();
   const roots = new WeakSet();

   const active = () => {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return element;
   };
   const hostOf = box => {
    const root = box.getRootNode();
    return root instanceof ShadowRoot && root.querySelectorAll(editable).length === 1 ? root.host : null;
   };
   const tokens = box => [box, hostOf(box)].flatMap(el => (el?.getAttribute('autocomplete') ?? '').toLowerCase().split(/\\s+/));
   const words = box => [box, hostOf(box)].flatMap(el => el === null ? [] : [
     ...['name', 'id', 'placeholder', 'aria-label', 'label', 'title'].map(name => el.getAttribute(name)),
     ...(el.getAttribute('aria-labelledby') ?? '').split(/\\s+/).map(id => id && el.getRootNode().getElementById?.(id)?.textContent),
     ...Array.from(el.labels ?? [], label => label.textContent),
    ]).filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ');
   const siblings = box => box.form ? Array.from(box.form.elements)
    : Array.from(box.getRootNode().querySelectorAll('input,select,textarea')).filter(other => !other.form);
   const isCard = box => tokens(box).some(token => token.startsWith('cc-')) || cardWords.test(words(box));
   const isDigit = box => box instanceof HTMLInputElement && !plain.includes(box.type) && box.maxLength === 1;
   const isPrivate = box => {
    if (!(box instanceof HTMLInputElement ? !plain.includes(box.type) : box instanceof HTMLTextAreaElement || box?.isContentEditable)) return false;
    if (box.type === 'password') passwords.add(box);
    const marks = tokens(box);
    if (passwords.has(box) || hostOf(box)?.getAttribute('type')?.toLowerCase() === 'password'
      || marks.some(token => token.endsWith('password')) || marks.includes('one-time-code')) return true;
    if (marks.some(token => token.startsWith('cc-'))) return false;
    const said = words(box);
    const postal = marks.includes('postal-code') || /\\b(?:postal|zip|post\\s*code)\\b/i.test(said);
    if (passwordWords.test(said) || (!postal && /\\bpin\\b/i.test(said))) return true;
    if (cardWords.test(said)) return false;
    if (codeWords.test(said) || (!postal && !shopWords.test(said) && anyCodeWords.test(said))) return !siblings(box).some(other => other !== box && isCard(other));
    const digits = isDigit(box) ? siblings(box).filter(isDigit).length : 0;
    return digits >= 4 && digits <= 8;
   };

   let told = '';
   const state = () => {
    const box = document.hasFocus() ? active() : null;
    return { box: isPrivate(box), frame: /^(?:iframe|frame|object|embed)$/i.test(box?.tagName ?? '') };
   };
   const watched = new MutationObserver(() => update());
   const update = () => {
    const now = state();
    watched.disconnect();
    if (now.box || now.frame) for (let root = active()?.getRootNode(); root; root = root.host?.getRootNode())
     watched.observe(root, { childList: true, subtree: true });
    if (told === JSON.stringify(now)) return;
    told = JSON.stringify(now);
    send(now);
   };
   const retyped = new MutationObserver(changes => {
    for (const { target, oldValue } of changes) if (oldValue?.toLowerCase() === 'password') passwords.add(target);
    update();
   });
   const listen = root => {
    if (roots.has(root)) return;
    roots.add(root);
    root.addEventListener('focus', entered, true);
    root.addEventListener('blur', () => setTimeout(update, 0), true);
    retyped.observe(root === window ? document : root, { subtree: true, attributeFilter: ['type'], attributeOldValue: true });
   };
   const entered = event => {
    for (const node of event.composedPath()) if (node instanceof ShadowRoot) listen(node);
    update();
   };
   listen(window);
   addEventListener('pagehide', () => send({ gone: true }), true);
   addEventListener('pageshow', event => {
    if (!event.persisted) return;
    send({ ready: true });
    send(state());
   }, true);
   channel.addEventListener('message', event => {
    update();
    send({ ...state(), answer: Number(event.data) });
   });
   send({ ready: true });
  })();
  """;

 interface Reporter { void attach(WebView web, WebViewCompat.WebMessageListener heard); }

 private final WebView host;
 private final Reporter reporter;
 private final BiConsumer<JSObject, Boolean> report;
 private final Map<View, Website> websites = new HashMap<>();
 private JSObject expected;

 GracePrivateField(WebView host, BiConsumer<JSObject, Boolean> report) { this(host, report, GracePrivateField::unseenByThePage); }

 GracePrivateField(WebView host, BiConsumer<JSObject, Boolean> report, Reporter reporter) {
  this.host = host;
  this.reporter = reporter;
  this.report = report;
  ViewParent above = host.getParent();
  while (above != null && !(above instanceof FrameLayout)) above = above.getParent();
  if (above != null) ((FrameLayout) above).setOnHierarchyChangeListener(this);
 }

 static void unseenByThePage(WebView web, WebViewCompat.WebMessageListener heard) {
  var world = WebViewCompat.getExecutionWorld(web, WORLD);
  WebViewCompat.addWebMessageListener(web, CHANNEL, Set.of("*"), world, heard);
  WebViewCompat.addJavaScriptOnEvent(web, SCRIPT, WebViewCompat.INJECTION_EVENT_DOCUMENT_START, Set.of("*"), world);
 }

 void expect(JSObject website) { expected = website; }

 void ask(String id, Consumer<JSObject> answer) {
  for (Website website : websites.values()) if (website.id.equals(id)) {
   website.ask(answer);
   return;
  }
  answer.accept(new JSObject().put("supported", false).put("focused", true).put("changes", 0));
 }

 @Override public void onChildViewAdded(View parent, View child) {
  if (expected == null || !(child instanceof ViewGroup container) || !(container.getChildAt(0) instanceof WebView web) || web == host) return;
  JSObject named = expected;
  expected = null;
  Website website = new Website(named, web);
  try {
   reporter.attach(web, website);
   websites.put(child, website);
  } catch (RuntimeException | LinkageError unsupported) {
   websites.remove(child);
  }
 }

 @Override public void onChildViewRemoved(View parent, View child) {
  Website removed = websites.remove(child);
  if (removed != null) removed.left();
 }

 private final class Website implements WebViewCompat.WebMessageListener {
  private final JSObject named;
  private final String id;
  private final WebView web;
  private final Set<String> frames = new HashSet<>();
  private final Map<Integer, Consumer<JSObject>> asked = new HashMap<>();
  private JavaScriptReplyProxy page;
  private String document = "";
  private boolean box;
  private boolean frame;
  private boolean focused;
  private int changes;
  private int asks;

  Website(JSObject named, WebView web) {
   this.named = named;
   this.id = named.getString("id", "");
   this.web = web;
  }

  @Override public void onPostMessage(WebView view, WebMessageCompat message, Uri origin, boolean mainFrame, JavaScriptReplyProxy reply) {
   JSONObject said;
   String from;
   try {
    said = new JSONObject(String.valueOf(message.getData()));
    from = said.getString("page");
   } catch (JSONException unreadable) {
    return;
   }
   if (!mainFrame) {
    if (said.optBoolean("box")) {
     frames.add(from);
     frame = true;
     if (page != null) page.postMessage("0");
    } else frames.remove(from);
   } else if (said.optBoolean("ready")) {
    left();
    page = reply;
    document = from;
   } else if (!from.equals(document)) {
    return;
   } else if (said.optBoolean("gone")) {
    left();
    page = null;
   } else {
    box = said.optBoolean("box");
    frame = said.optBoolean("frame");
   }
   settle();
   Consumer<JSObject> waiting = asked.remove(said.optInt("answer", 0));
   if (waiting != null) waiting.accept(answer(focused));
  }

  private void settle() {
   boolean now = box || (frame && !frames.isEmpty());
   if (now == focused) return;
   focused = now;
   changes++;
   report.accept(named, now);
  }

  void left() {
   box = false;
   frame = false;
   frames.clear();
   settle();
   List<Consumer<JSObject>> unanswered = new ArrayList<>(asked.values());
   asked.clear();
   for (Consumer<JSObject> waiting : unanswered) waiting.accept(answer(true));
  }

  void ask(Consumer<JSObject> waiting) {
   if (page == null) {
    waiting.accept(answer(true));
    return;
   }
   int ask = ++asks;
   asked.put(ask, waiting);
   web.postDelayed(() -> {
    Consumer<JSObject> late = asked.remove(ask);
    if (late != null) late.accept(answer(true));
   }, ANSWER_MS);
   page.postMessage(String.valueOf(ask));
  }

  private JSObject answer(boolean privately) {
   return new JSObject().put("supported", true).put("focused", privately).put("changes", changes);
  }
 }
}
