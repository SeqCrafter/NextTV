/**
 * artplayer-plugin-danmuku compares config changes with JSON.stringify.
 * Function loaders stringify to undefined, so switching one loader function
 * to another can be ignored. Clear with an array first to force the update.
 */
export async function replaceDanmakuLoader(danmakuPlugin, loader) {
  if (!danmakuPlugin) return;

  try {
    danmakuPlugin.config({ danmuku: [] });
    await danmakuPlugin.load();

    danmakuPlugin.config({ danmuku: loader });
    await danmakuPlugin.load();
  } catch (error) {
    // 插件已通过 error 事件显示提示，捕获 load 的拒绝以免产生未处理异常。
    console.error("弹幕加载失败:", error);
  }
}

export function bindDanmakuLoadNotices(art) {
  let isSourceLoad = false;

  art.on("artplayerPluginDanmuku:config", (option) => {
    // 空数组用于初始化和切集清空，不应触发加载结果提示。
    isSourceLoad = typeof option.danmuku === "function";
  });

  art.on("artplayerPluginDanmuku:loaded", (danmus) => {
    if (!isSourceLoad) return;

    art.notice.show = danmus.length > 0
      ? "弹幕装填成功"
      : "弹幕加载失败，请手动设置弹幕";
  });

  art.on("artplayerPluginDanmuku:error", () => {
    art.notice.show = "弹幕加载失败，请手动设置弹幕";
  });
}
