package com.omnitype.ime

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class StoredClip(
    val id: Long,
    val title: String,
    val content: String,
    val isPinned: Boolean,
    val createdAtMs: Long
)

/**
 * Local SQLite storage for Clipboard Vault, Notes & Personal Dictionary (Section 19.7).
 */
class SeptanteDatabaseHelper(context: Context) : SQLiteOpenHelper(context, "septante_vault.db", null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE clips (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                is_pinned INTEGER NOT NULL DEFAULT 0,
                is_trashed INTEGER NOT NULL DEFAULT 0,
                created_at_ms INTEGER NOT NULL
            )"""
        )
        db.execSQL("CREATE TABLE personal_dict (word TEXT PRIMARY KEY)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    fun saveClip(title: String, content: String, isPinned: Boolean = false): Long {
        val cv = ContentValues().apply {
            put("title", title)
            put("content", content)
            put("is_pinned", if (isPinned) 1 else 0)
            put("created_at_ms", System.currentTimeMillis())
        }
        return writableDatabase.insert("clips", null, cv)
    }

    fun searchClips(query: String): List<StoredClip> {
        val out = mutableListOf<StoredClip>()
        val like = "%$query%"
        val cursor = readableDatabase.rawQuery(
            "SELECT id, title, content, is_pinned, created_at_ms FROM clips WHERE is_trashed = 0 AND (title LIKE ? OR content LIKE ?) ORDER BY is_pinned DESC, created_at_ms DESC LIMIT 100",
            arrayOf(like, like)
        )
        cursor.use {
            while (it.moveToNext()) {
                out.add(
                    StoredClip(
                        id = it.getLong(0),
                        title = it.getString(1),
                        content = it.getString(2),
                        isPinned = it.getInt(3) == 1,
                        createdAtMs = it.getLong(4)
                    )
                )
            }
        }
        return out
    }
}
