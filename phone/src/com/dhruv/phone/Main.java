package com.dhruv.phone;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.FrameLayout;

/** His window: the orb and the notebook. */
public class Main extends Activity {
  FrameLayout box;
  @Override protected void onCreate(Bundle b) { super.onCreate(b); getWindow().setStatusBarColor(0xFF05090C); getWindow().setNavigationBarColor(0xFF05090C); box = new FrameLayout(this); box.setBackgroundColor(0xFF05090C); box.setFitsSystemWindows(true); setContentView(box); }
  @Override protected void onStart() {
    super.onStart(); if (!Dhruv.may(this, Manifest.permission.RECORD_AUDIO) || !Safe.store(this).getBoolean("setup", false)) { startActivity(new Intent(this, Setup.class)); return; }
    startForegroundService(new Intent(this, Dhruv.class)); attach(0);
  }
  private void attach(int n) { Dhruv d = Dhruv.me; if (d == null) { if (n < 40) box.postDelayed(() -> attach(n + 1), 100); return; } if (isFinishing() || !started) return; d.screen = this; d.place(); }
  private boolean started; @Override protected void onResume() { super.onResume(); started = true; attach(0); }
  @Override protected void onStop() { super.onStop(); started = false; Dhruv d = Dhruv.me; if (d != null && d.screen == this) { d.screen = null; d.place(); } }
  @Override public void onBackPressed() { moveTaskToBack(true); }
}
