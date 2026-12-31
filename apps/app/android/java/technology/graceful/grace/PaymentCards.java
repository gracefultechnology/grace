package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.os.Build;
import android.text.InputFilter;
import android.text.InputType;
import android.text.method.DigitsKeyListener;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.File;
import java.security.KeyStore;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import javax.crypto.AEADBadTagException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// spec/app/index.md, "Payment cards stay in the private Android vault"; spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
final class PaymentCards {
 private static final String KEY_ALIAS = "technology.graceful.grace.payment-cards.v1";
 private final Activity activity;
 private final long generation;
 private final JsonCredentialSlots store;
 private final String owner;
 private final Dialog dialog;
 private final LinearLayout body;
 private final Runnable invalidate;
 private final int space;

 PaymentCards(Activity activity, Runnable done) throws Exception {
  this.activity = activity;
  generation = GracePasswordsOwner.generation();
  owner = currentOwner();
  store = new JsonCredentialSlots(directory(activity), KEY_ALIAS, slot -> owner.equals(slot) ? 65536 : 0);
  dialog = new Dialog(activity);
  dialog.setTitle("Payment cards");
  var window = dialog.getWindow();
  window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
  space = Math.round(18 * activity.getResources().getDisplayMetrics().density);
  var scroll = new ScrollView(activity);
  scroll.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
  if (Build.VERSION.SDK_INT >= 29) scroll.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
  if (Build.VERSION.SDK_INT >= 34) scroll.setAccessibilityDataSensitive(View.ACCESSIBILITY_DATA_SENSITIVE_YES);
  body = new LinearLayout(activity);
  body.setOrientation(LinearLayout.VERTICAL);
  body.setPadding(space, space, space, space);
  scroll.addView(body);
  dialog.setContentView(scroll);
  invalidate = () -> activity.runOnUiThread(this::close);
  dialog.setOnDismissListener(ignored -> {
   GracePasswordsOwner.releaseCards(invalidate);
   body.removeAllViews();
   done.run();
  });
 }

 private String currentOwner() throws Exception {
  if (activity.isDestroyed() || activity.isFinishing() || !PasswordVaultAccess.get(activity).unlocked()
      || generation != GracePasswordsOwner.generation() || !GracePasswordsOwner.admitted(activity)) throw new IllegalStateException();
  var session = GracePasswordsOwner.stableSession(activity);
  if (session == null) throw new IllegalStateException();
  return owner(session);
 }

 private static String owner(CloudDeviceAccount.Session session) {
  return new JSONArray().put(BuildConfig.CLOUD_PROFILE).put(BuildConfig.CLOUD_API_ORIGIN)
   .put(session.organizationId()).put(session.accountId()).toString();
 }

 void show() throws Exception {
  list();
  if (!GracePasswordsOwner.claimCards(generation, invalidate)) throw new IllegalStateException();
  try {
   dialog.show();
   dialog.getWindow().setLayout(Math.min(space * 26, activity.getResources().getDisplayMetrics().widthPixels - space * 2),
    WindowManager.LayoutParams.WRAP_CONTENT);
  } catch (RuntimeException failure) {
   GracePasswordsOwner.releaseCards(invalidate);
   throw failure;
  }
 }

 void close() {
  body.removeAllViews();
  dialog.dismiss();
 }

 private interface Action { void run() throws Exception; }

 private void button(String title, Action action) {
  var button = new Button(activity);
  button.setText(title);
  button.setAllCaps(false);
  button.setTextSize(20);
  button.setFilterTouchesWhenObscured(true);
  button.setOnClickListener(view -> {
   try {
    if (!dialog.isShowing() || !dialog.getWindow().getDecorView().hasWindowFocus()
        || !owner.equals(currentOwner())) { close(); return; }
    action.run();
   } catch (Exception unavailable) {
    close();
   }
  });
  body.addView(button);
 }

 private TextView label(String text) {
  var label = new TextView(activity);
  label.setTextSize(20);
  label.setText(text);
  label.setPadding(0, space / 2, 0, space / 2);
  body.addView(label);
  return label;
 }

 private EditText field(String name, String value, int max) {
  var field = new EditText(activity) {
   @Override public boolean onTextContextMenuItem(int id) {
    if (id == android.R.id.copy || id == android.R.id.cut || id == android.R.id.shareText) return false;
    return super.onTextContextMenuItem(id);
   }

   @Override public boolean performAccessibilityAction(int action, android.os.Bundle args) {
    if (action == android.view.accessibility.AccessibilityNodeInfo.ACTION_COPY ||
        action == android.view.accessibility.AccessibilityNodeInfo.ACTION_CUT) return false;
    return super.performAccessibilityAction(action, args);
   }
  };
  if (Build.VERSION.SDK_INT >= 34) field.setAccessibilityDataSensitive(View.ACCESSIBILITY_DATA_SENSITIVE_YES);
  field.setContentDescription(name);
  field.setTextSize(22);
  field.setInputType(InputType.TYPE_CLASS_NUMBER);
  field.setKeyListener(DigitsKeyListener.getInstance("0123456789"));
  field.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
  field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});
  field.setLongClickable(false);
  field.setSaveEnabled(false);
  field.setFilterTouchesWhenObscured(true);
  if (max == 19) {
   field.setTransformationMethod(android.text.method.PasswordTransformationMethod.getInstance());
   field.setRawInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
   field.setTextIsSelectable(false);
  }
  field.setText(value);
  body.addView(field);
  return field;
 }

 private JSONArray read() throws Exception {
  String stored = store.read(owner);
  return stored == null ? new JSONArray() : new JSONArray(stored);
 }

 private void write(JSONArray cards) throws Exception {
  if (!owner.equals(currentOwner())) throw new IllegalStateException();
  synchronized (GracePasswordsOwner.class) {
   if (generation != GracePasswordsOwner.generation()) throw new IllegalStateException();
   if (cards.length() == 0) store.remove(owner);
   else store.write(owner, cards.toString());
   GraceKnownSecretRedactor.invalidate();
  }
  list();
 }

 private void list() throws Exception {
  body.removeAllViews();
  var cards = read();
  label(cards.length() == 0 ? "No payment cards saved." : "Choose a card to view or change it.");
  for (int i = 0; i < cards.length(); i++) {
   int index = i;
   String number = cards.getJSONObject(i).getString("number");
   button("Card ending in " + number.substring(number.length() - 4), () -> edit(index));
  }
  button("Add a card", () -> edit(-1));
  button("Done", this::close);
 }

 private void edit(int index) throws Exception {
  body.removeAllViews();
  var card = index < 0 ? new JSONObject() : read().getJSONObject(index);
  label("Card number");
  var number = field("Card number", card.optString("number"), 19);
  var reveal = new android.widget.CheckBox(activity);
  reveal.setText("Show card number");
  reveal.setTextSize(18);
  reveal.setSaveEnabled(false);
  reveal.setFilterTouchesWhenObscured(true);
  reveal.setOnCheckedChangeListener((view, checked) -> {
   try {
    if (!owner.equals(currentOwner())) { close(); return; }
    number.setTransformationMethod(checked ? null : android.text.method.PasswordTransformationMethod.getInstance());
    number.setSelection(number.length());
   } catch (Exception unavailable) { close(); }
  });
  body.addView(reveal);
  label("Expiration month (MM)");
  var month = field("Expiration month", card.optString("month"), 2);
  label("Expiration year (YYYY)");
  var year = field("Expiration year", card.optString("year"), 4);
  var error = label("");
  error.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
  button("Save card", () -> {
   String digits = number.getText().toString();
   String mm = month.getText().toString();
   String yyyy = year.getText().toString();
   if (!validNumber(digits)) { error.setText("Check the card number."); return; }
   if (!validExpiration(mm, yyyy, YearMonth.now())) {
    error.setText("Check the expiration date.");
    return;
   }
   var cards = read();
   for (int i = 0; i < cards.length(); i++) {
    if (i != index && digits.equals(cards.getJSONObject(i).getString("number"))) {
     error.setText("This card is already saved.");
     return;
    }
   }
   cards.put(index < 0 ? cards.length() : index, new JSONObject().put("number", digits).put("month", mm).put("year", yyyy));
   write(cards);
  });
  if (index >= 0) button("Delete card", () -> {
   body.removeAllViews();
   String saved = card.getString("number");
   label("Delete the card ending in " + saved.substring(saved.length() - 4) + "?");
   button("Delete", () -> {
    var cards = read();
    cards.remove(index);
    write(cards);
   });
   button("Cancel", this::list);
  });
  button("Cancel", this::list);
 }

 static final class CannotOpen extends Exception {
  CannotOpen(Exception cause) { super("Saved cards can no longer be opened", cause); }
 }

 private static File directory(Context context) { return new File(context.getNoBackupFilesDir(), "payment-cards"); }

 static boolean saved(Context context) {
  var directory = directory(context);
  if (!directory.exists()) return false;
  var records = directory.list();
  return records == null || records.length > 0;
 }

 static List<String> cardNumbersForOwner(Context context) throws Exception {
  if (!PasswordVaultAccess.get(context).unlocked()) throw new IllegalStateException("Saved cards are locked");
  var session = GracePasswordsOwner.stableSession(context);
  if (session == null) return Collections.emptyList();
  String owner = owner(session);
  var store = new JsonCredentialSlots(directory(context), KEY_ALIAS, slot -> owner.equals(slot) ? 65536 : 0);
  try {
   String stored = store.read(owner);
   if (stored == null) return Collections.emptyList();
   var cards = new JSONArray(stored);
   List<String> numbers = new ArrayList<>(cards.length());
   for (int i = 0; i < cards.length(); i++) numbers.add(cards.getJSONObject(i).getString("number"));
   return numbers;
  } catch (AEADBadTagException | JSONException damaged) {
   throw new CannotOpen(damaged);
  } catch (IllegalStateException failed) {
   var keys = KeyStore.getInstance("AndroidKeyStore");
   keys.load(null);
   if (!keys.containsAlias(KEY_ALIAS)) throw new CannotOpen(failed);
   throw failed;
  }
 }

 static boolean validExpiration(String month, String year, YearMonth now) {
  if (!month.matches("0?[1-9]|1[0-2]") || !year.matches("[0-9]{4}")) return false;
  try {
   return !YearMonth.of(Integer.parseInt(year), Integer.parseInt(month)).isBefore(now);
  } catch (NumberFormatException invalid) {
   return false;
  }
 }

 static boolean validNumber(String digits) {
  if (!digits.matches("[0-9]{12,19}") || digits.matches("0+")) return false;
  int sum = 0;
  for (int i = 0; i < digits.length(); i++) {
   int n = digits.charAt(digits.length() - i - 1) - '0';
   if (i % 2 != 0) n *= 2;
   sum += n > 9 ? n - 9 : n;
  }
  return sum % 10 == 0;
 }
}
