package com.dhruv.phone;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONObject;

/** His memory, in a file only this app can open. The same tables as on the laptop. */
final class Db extends SQLiteOpenHelper {
  Db(Context c) { super(c, "dhruv.db", null, 1); }
  @Override public void onCreate(SQLiteDatabase d) {
    for (String s : new String[] {
      "CREATE TABLE talk(id INTEGER PRIMARY KEY, at INTEGER, who TEXT, text TEXT)", "CREATE TABLE fact(id INTEGER PRIMARY KEY, at INTEGER, text TEXT UNIQUE)",
      "CREATE TABLE item(id INTEGER PRIMARY KEY, at INTEGER, kind TEXT, text TEXT, due INTEGER, repeat TEXT, done INTEGER DEFAULT 0)", "CREATE TABLE contact(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, phone TEXT, email TEXT)",
      "CREATE TABLE log(id INTEGER PRIMARY KEY, at INTEGER, action TEXT, detail TEXT, result TEXT)", "CREATE TABLE spend(month TEXT PRIMARY KEY, usd REAL DEFAULT 0, asks INTEGER DEFAULT 0)", "CREATE TABLE setting(key TEXT PRIMARY KEY, value TEXT)",
      "CREATE VIRTUAL TABLE talk_fts USING fts4(text)", "CREATE TRIGGER talk_ai AFTER INSERT ON talk BEGIN INSERT INTO talk_fts(docid,text) VALUES(new.id,new.text); END", "CREATE TRIGGER talk_ad AFTER DELETE ON talk BEGIN DELETE FROM talk_fts WHERE docid=old.id; END" }) d.execSQL(s);
  }
  @Override public void onUpgrade(SQLiteDatabase d, int a, int b) { }
  synchronized String run(String sql, JSONArray a) throws Exception {
    Object[] v = new Object[a.length()]; for (int i = 0; i < v.length; i++) { Object x = a.isNull(i) ? null : a.get(i); v[i] = x instanceof Integer ? Long.valueOf((Integer) x) : x instanceof Boolean ? Long.valueOf((Boolean) x ? 1 : 0) : x; }
    if (!sql.trim().toUpperCase().startsWith("SELECT")) { getWritableDatabase().execSQL(sql, v); return "[]"; }
    // Values are typed here, because Android would send every one of them as text.
    try (Cursor c = getReadableDatabase().rawQueryWithFactory((db, drv, table, q) -> { for (int i = 0; i < v.length; i++) { if (v[i] == null) q.bindNull(i + 1); else if (v[i] instanceof Long) q.bindLong(i + 1, (Long) v[i]); else if (v[i] instanceof Double) q.bindDouble(i + 1, (Double) v[i]); else q.bindString(i + 1, String.valueOf(v[i])); } return new android.database.sqlite.SQLiteCursor(drv, table, q); }, sql, null, "")) {
      JSONArray out = new JSONArray(); String[] n = c.getColumnNames();
      while (c.moveToNext()) { JSONObject o = new JSONObject(); for (int i = 0; i < n.length; i++) o.put(n[i], c.getType(i) == Cursor.FIELD_TYPE_NULL ? JSONObject.NULL : c.getType(i) == Cursor.FIELD_TYPE_INTEGER ? (Object) c.getLong(i) : c.getType(i) == Cursor.FIELD_TYPE_FLOAT ? (Object) c.getDouble(i) : c.getString(i)); out.put(o); }
      return out.toString();
    }
  }
}
