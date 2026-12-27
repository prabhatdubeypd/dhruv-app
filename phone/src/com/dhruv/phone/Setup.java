package com.dhruv.phone;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** First-time setup, one step at a time. His brain never sees what is typed here. */
public class Setup extends Activity {
  private static final int INK = 0xFFE6F1F5, DIM = 0xFF86A0AB, HOT = 0xFFFFA62B, BG = 0xFF05090C, LIFT = 0xFF101B21;
  private LinearLayout box; 
  private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private TextView text(String s, int size, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color); t.setPadding(0, dp(4), 0, dp(4)); t.setLineSpacing(0, 1.15f); box.addView(t); return t; }
  private void step(String title, boolean ok, String why) { View line = new View(this); line.setBackgroundColor(0xFF1F343E); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(1)); p.topMargin = dp(20); p.bottomMargin = dp(12); box.addView(line, p); text((ok ? "✓  " : "") + title, 17, ok ? HOT : INK); text(why, 14, DIM); }
  private Button button(String s, boolean main, View.OnClickListener l) {
    Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(15); b.setTextColor(main ? 0xFF1A0F00 : INK); GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(10)); g.setColor(main ? HOT : LIFT); b.setBackground(g); b.setStateListAnimator(null);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(48)); p.topMargin = dp(8); box.addView(b, p); b.setOnClickListener(l); return b;
  }
  private EditText field(String hint, int type) { EditText e = new EditText(this); e.setHint(hint); e.setHintTextColor(0xFF5D7480); e.setTextColor(INK); e.setInputType(type); e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO); box.addView(e); return e; }
  private void say(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); getWindow().setStatusBarColor(BG); getWindow().setNavigationBarColor(BG);
    ScrollView s = new ScrollView(this); s.setBackgroundColor(BG); s.setFitsSystemWindows(true); box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(22), dp(24), dp(22), dp(40)); s.addView(box); setContentView(s);
  }
  @Override protected void onResume() { super.onResume(); draw(); }
  @Override protected void onPause() { super.onPause();  }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { if (c == 1 && Dhruv.may(this, Manifest.permission.RECORD_AUDIO)) { startForegroundService(new Intent(this, Dhruv.class)); if (Dhruv.me != null) Dhruv.me.listen(true); } draw(); }

  private void draw() {
    box.removeAllViews(); boolean mic = Dhruv.may(this, Manifest.permission.RECORD_AUDIO), people = Dhruv.may(this, Manifest.permission.READ_CONTACTS), hands = Hands.me != null, stays = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    if (mic && Dhruv.me == null) startForegroundService(new Intent(this, Dhruv.class));
    text("Set up Dhruv", 26, INK); text("Do them in order. You can stop after the second and come back later.", 14, DIM);

    step("1. Microphone", mic, "He listens for his name on this phone. Everything else he hears is dropped. Android shows its microphone sign while he listens.");
    if (!mic) button("Allow microphone and notifications", true, v -> requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS }, 1));
    step("2. His hands", hands, "Lets him open apps, press buttons, type and show himself over other apps. In the list, open Downloaded apps and turn on Dhruv. If it is greyed out: Settings, Apps, Dhruv, the three dots, Allow restricted settings.");
    if (!hands) button("Open Accessibility", mic, v -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
    step("3. People and calls", people, "To find “Mummy” in your contacts and call her. He asks before every call.");
    if (!people) button("Allow contacts and calls", false, v -> requestPermissions(new String[] { Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE }, 2));
    step("4. Keep him awake", stays, "OnePlus closes quiet apps to save battery. This stops that. Also open Dhruv in Settings, Apps, Battery usage, and allow background activity and auto-launch.");
    if (!stays) button("Let him stay on", false, v -> startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))));


    boolean light = Settings.System.canWrite(this), files = Environment.isExternalStorageManager();
    step("Extras", light && files, "Only if you want them.");
    if (!light) button("Let him change brightness", false, v -> startActivity(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + getPackageName()))));
    if (!files) button("Let him find and open files", false, v -> startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getPackageName()))));
    if (mic) { button("Done", true, v -> { Safe.store(this).edit().putBoolean("setup", true).apply(); startActivity(new Intent(this, Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)); finish(); }); }
    String oops = Safe.store(this).getString("oops", ""), speed = Safe.store(this).getString("voiceSpeed", ""); if (!speed.isEmpty()) text("His voice: " + speed, 12, DIM); if (!oops.isEmpty()) text("Last problem: " + oops, 12, DIM);
  }


}
