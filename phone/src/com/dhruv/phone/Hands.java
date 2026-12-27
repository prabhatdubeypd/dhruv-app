package com.dhruv.phone;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** His hands: pressing, typing and reading what is on the screen, the floating orb, and the lock screen. */
public class Hands extends AccessibilityService {
  static volatile Hands me;
  private final Handler h = new Handler(Looper.getMainLooper());
  @Override protected void onServiceConnected() { me = this; }
  @Override public boolean onUnbind(Intent i) { me = null; return super.onUnbind(i); }
  @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
  @Override public void onInterrupt() { }

  /* ---- the orb, floating over whatever is open ---- */
  private View over; private WindowManager.LayoutParams at;
  void show(View v) {
    if (over == v) return; hide(); Dhruv.loose(v); DisplayMetrics d = getResources().getDisplayMetrics();
    at = new WindowManager.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (int) (Math.min(480, d.heightPixels / d.density * 0.62f) * d.density), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
    at.gravity = Gravity.CENTER; at.setTitle("Dhruv");
    try { getSystemService(WindowManager.class).addView(v, at); over = v; } catch (RuntimeException e) { Dhruv.oops("orb", e); }
  }
  void hide() { if (over != null) { try { getSystemService(WindowManager.class).removeViewImmediate(over); } catch (RuntimeException e) { /* already gone */ } over = null; } }
  /** Touches go through him to the app below, except while he waits for a yes or no. */
  void touch(boolean on) { if (over == null) return; at.flags = on ? at.flags & ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL : at.flags | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; getSystemService(WindowManager.class).updateViewLayout(over, at); }

  /* ---- finding things on the screen ---- */
  private List<AccessibilityNodeInfo> roots(String pkg) {
    List<AccessibilityNodeInfo> l = new ArrayList<>();
    for (AccessibilityWindowInfo w : getWindows()) { if (w.getType() == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue; AccessibilityNodeInfo r = w.getRoot(); if (r == null) continue; if (pkg != null ? pkg.contentEquals(String.valueOf(r.getPackageName())) : w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION || w.isFocused()) l.add(r); }
    return l;
  }
  static String words(AccessibilityNodeInfo n) { CharSequence t = n.getText(); if (t == null || t.length() == 0) t = n.getContentDescription(); return t == null ? "" : t.toString().trim(); }
  private void all(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> l, int depth) { if (n == null || depth > 50 || l.size() > 3000) return; if (n.isVisibleToUser()) l.add(n); for (int i = 0; i < n.getChildCount(); i++) all(n.getChild(i), l, depth + 1); }
  List<AccessibilityNodeInfo> all(String pkg) { List<AccessibilityNodeInfo> l = new ArrayList<>(); for (AccessibilityNodeInfo r : roots(pkg)) all(r, l, 0); return l; }
  /** By part name, exact words, words that contain, or the first box to type in. */
  private List<AccessibilityNodeInfo> find(JSONObject q) {
    String pkg = q.optString("pkg", null), exact = q.optString("text", null), has = q.optString("has", null); JSONArray ids = q.optJSONArray("ids"); boolean edit = q.optBoolean("edit"); List<AccessibilityNodeInfo> out = new ArrayList<>();
    if (ids != null) { for (AccessibilityNodeInfo r : roots(pkg)) for (int i = 0; i < ids.length(); i++) for (AccessibilityNodeInfo n : r.findAccessibilityNodeInfosByViewId(pkg + ":id/" + ids.optString(i))) if (n.isVisibleToUser()) out.add(n); if (!out.isEmpty() || (exact == null && has == null && !edit)) return out; }
    for (AccessibilityNodeInfo n : all(pkg)) { String w = words(n).toLowerCase(); if (exact != null && w.equals(exact.toLowerCase()) || has != null && !w.isEmpty() && w.length() < 90 && w.contains(has.toLowerCase()) || edit && n.isEditable()) out.add(n); }
    return out;
  }
  private boolean press(AccessibilityNodeInfo n) { for (AccessibilityNodeInfo p = n; p != null; p = p.getParent()) if (p.isClickable() && p.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true; return tap(n); }
  private boolean tap(AccessibilityNodeInfo n) { Rect r = new Rect(); n.getBoundsInScreen(r); Path p = new Path(); p.moveTo(r.exactCenterX(), r.exactCenterY()); return dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, 60)).build(), null, null); }
  private static boolean secret(AccessibilityNodeInfo n) { return n != null && n.isPassword(); }

  /** One move at a time, asked for by his skills. Runs on a background thread. */
  Object act(JSONObject q) throws Exception {
    String op = q.getString("op"); long end = System.currentTimeMillis() + q.optInt("ms", 0); List<AccessibilityNodeInfo> l;
    switch (op) {
      case "front": for (AccessibilityWindowInfo w : getWindows()) if (w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION && w.isActive() && w.getRoot() != null) return Dhruv.me.appName(String.valueOf(w.getRoot().getPackageName())); return "";
      case "text": case "list": do { l = find(q); if (!l.isEmpty()) break; Thread.sleep(150); } while (System.currentTimeMillis() < end);
        if (op.equals("text")) return l.isEmpty() ? JSONObject.NULL : words(l.get(0)); { JSONArray a = new JSONArray(); for (AccessibilityNodeInfo n : l) a.put(words(n)); return a; }
      case "click": do { l = find(q); if (!l.isEmpty()) break; Thread.sleep(150); } while (System.currentTimeMillis() < end); if (l.isEmpty()) return JSONObject.NULL; { AccessibilityNodeInfo n = l.get(Math.min(q.optInt("nth", 0), l.size() - 1)); String w = words(n); return press(n) ? (w.isEmpty() ? "it" : w) : JSONObject.NULL; }
      case "set": do { l = find(q); if (!l.isEmpty()) break; Thread.sleep(150); } while (System.currentTimeMillis() < end); if (l.isEmpty()) return "none"; { AccessibilityNodeInfo n = l.get(0); if (secret(n)) return "secret"; n.performAction(AccessibilityNodeInfo.ACTION_FOCUS); Bundle b = new Bundle(); b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, q.getString("value")); return n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b) ? "ok" : "failed"; }
      case "type": { AccessibilityNodeInfo n = findFocus(AccessibilityNodeInfo.FOCUS_INPUT); if (n == null) { for (AccessibilityNodeInfo x : all(null)) if (x.isEditable()) { n = x; break; } } if (n == null) return "none"; if (secret(n)) return "secret"; CharSequence had = n.isShowingHintText() ? "" : n.getText(); Bundle b = new Bundle(); b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, (had == null || had.length() == 0 ? "" : had + " ") + q.getString("value")); return n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b) ? "ok" : "failed"; }
      case "screen": { Set<String> s = new LinkedHashSet<>(); int len = 0; for (AccessibilityNodeInfo n : all(null)) { if (secret(n)) continue; String w = words(n); if (!w.isEmpty() && s.add(w)) len += w.length(); if (len > 5000) break; } return String.join("\n", s); }
      case "scroll": { boolean up = q.optBoolean("up"); for (AccessibilityNodeInfo n : all(null)) if (n.isScrollable()) return n.performAction(up ? AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD : AccessibilityNodeInfo.ACTION_SCROLL_FORWARD); return false; }
      case "enter": { AccessibilityNodeInfo n = findFocus(AccessibilityNodeInfo.FOCUS_INPUT); return n != null && android.os.Build.VERSION.SDK_INT >= 30 && n.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId()); }
      case "key": switch (q.getString("key")) { case "back": return performGlobalAction(GLOBAL_ACTION_BACK); case "home": return performGlobalAction(GLOBAL_ACTION_HOME); case "recents": return performGlobalAction(GLOBAL_ACTION_RECENTS); case "notifications": return performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS); case "power": return performGlobalAction(GLOBAL_ACTION_POWER_DIALOG); case "lock": return performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN); case "screenshot": return performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT); default: return false; }
      default: throw new Exception("I can't do that on the phone yet");
    }
  }

  /** Turns the screen on, so he can be seen. */
  @SuppressWarnings("deprecation") static void wake(android.content.Context c) { c.getSystemService(PowerManager.class).newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "dhruv:wake").acquire(12000); }

}
