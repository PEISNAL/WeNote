package com.suiji.notes;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;

public class WeNoteWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "wenote_widget_prefs";
    public static final String KEY_TODOS = "pending_todos_json";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidgetView(context, appWidgetManager, appWidgetId);
        }
    }

    public static void refreshAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, WeNoteWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidgetView(context, mgr, id);
        }
    }

    private static void updateWidgetView(
        Context context,
        AppWidgetManager mgr,
        int widgetId
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_wenote);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String jsonStr = prefs.getString(KEY_TODOS, "[]");

        int[] itemViewIds = { R.id.widget_item_1, R.id.widget_item_2, R.id.widget_item_3 };
        try {
            JSONArray arr = new JSONArray(jsonStr);
            views.setTextViewText(R.id.widget_count, String.valueOf(arr.length()));
            if (arr.length() == 0) {
                views.setTextViewText(R.id.widget_item_1, "暂无待办");
                views.setTextColor(R.id.widget_item_1, 0xFF8E8E93);
                views.setViewVisibility(R.id.widget_item_1, View.VISIBLE);
                views.setViewVisibility(R.id.widget_item_2, View.GONE);
                views.setViewVisibility(R.id.widget_item_3, View.GONE);
            } else {
                for (int i = 0; i < itemViewIds.length; i++) {
                    if (i < arr.length()) {
                        views.setTextViewText(itemViewIds[i], "○  " + arr.optString(i, ""));
                        views.setTextColor(itemViewIds[i], 0xFF18181A);
                        views.setViewVisibility(itemViewIds[i], View.VISIBLE);
                    } else {
                        views.setViewVisibility(itemViewIds[i], View.GONE);
                    }
                }
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_count, "0");
        }

        views.setOnClickPendingIntent(R.id.widget_root, makeLaunchIntent(context, "open", 100));
        views.setOnClickPendingIntent(R.id.widget_btn_daily, makeLaunchIntent(context, "quick_daily", 101));
        views.setOnClickPendingIntent(R.id.widget_btn_lab, makeLaunchIntent(context, "quick_lab", 102));

        mgr.updateAppWidget(widgetId, views);
    }

    private static PendingIntent makeLaunchIntent(Context context, String action, int reqCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("wenote_action", action);
        return PendingIntent.getActivity(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
