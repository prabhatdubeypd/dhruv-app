package com.dhruv.phone;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart Android only lets an app use the microphone once the person taps it, so he asks for one tap. Also rings his reminders. */
public class Boot extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if ("due".equals(i.getAction())) { if (Dhruv.me != null) Dhruv.me.emit("window.__due&&__due()"); else Dhruv.note(c, 3, "Dhruv has a reminder for you", "Tap to hear it."); return; }
    if (Dhruv.me == null && Safe.store(c).getBoolean("on", false)) Dhruv.note(c, 2, "Tap to wake Dhruv", "After a restart he needs one tap before he can listen.");
  }
}
