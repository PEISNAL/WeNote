package com.suiji.notes;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.speech.RecognizerIntent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

@CapacitorPlugin(
    name = "SuijiVoice",
    permissions = {
        @Permission(
            strings = { Manifest.permission.RECORD_AUDIO },
            alias = "microphone"
        )
    }
)
public class SuijiVoicePlugin extends Plugin {

    @PluginMethod
    public void ensureAudioPermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
        } else {
            requestPermissionForAlias("microphone", call, "audioPermCallback");
        }
    }

    @PermissionCallback
    private void audioPermCallback(PluginCall call) {
        boolean granted = getPermissionState("microphone") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void startSpeechDictation(PluginCall call) {
        String lang = call.getString("lang", "zh-CN");
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
        );
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "请说话，正在转写为文字…");

        try {
            startActivityForResult(call, intent, "speechResultCallback");
        } catch (Exception e) {
            call.reject("Speech recognizer unavailable: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void speechResultCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result
                .getData()
                .getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty()) {
                ret.put("text", matches.get(0));
                call.resolve(ret);
                return;
            }
        }
        ret.put("text", "");
        call.resolve(ret);
    }

    @PluginMethod
    public void syncWidgetTodos(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(
            WeNoteWidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        // Use commit() so SharedPreferences is flushed synchronously before RemoteViews reads it
        prefs.edit().putString(WeNoteWidgetProvider.KEY_TODOS, items.toString()).commit();
        WeNoteWidgetProvider.refreshAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        String id = call.getString("id", "");
        String text = call.getString("text", "");
        Long triggerAt = call.getLong("triggerAt");
        if (triggerAt == null || triggerAt <= System.currentTimeMillis()) {
            call.resolve();
            return;
        }
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            int reqCode = Math.abs(id.hashCode());
            Intent intent = new Intent(ctx, ReminderReceiver.class);
            intent.putExtra("reminder_text", text);
            intent.putExtra("notif_id", reqCode);
            PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }
        call.resolve();
    }
}
