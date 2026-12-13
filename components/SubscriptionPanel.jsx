"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatedDialog } from "./AnimatedDialog";
import { MaterialSymbolsAdd, MaterialSymbolsCloseRounded, MaterialSymbolsDeleteOutlineRounded, MaterialSymbolsEditSquareOutline, MaterialSymbolsRefreshRounded } from "./icons";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useSubscriptionsStore } from "@/store/useSubscriptionsStore";
import * as defaultSubscriptionRuntime from "@/lib/subscriptions/clientRuntime";
import { detachSubscriptionSources } from "@/lib/subscriptions/merge";
import { subscribeToSubscriptionEvents } from "@/lib/subscriptions/events";
import { toSubscriptionErrorMessage } from "@/lib/subscriptions/errors";

const fieldClassName = "w-full rounded-lg border border-control-border bg-background-light px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted focus:border-primary-dark focus:ring-3 focus:ring-primary/15";

function formatTime(value) {
  if (!value) return "尚未检查";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function resultText(subscription) {
  if (subscription.checking) return "正在检查…";
  if (subscription.lastError) return subscription.lastError;
  const result = subscription.lastResult;
  if (!result) return "手动检查后将导入可用视频源";
  if (result.status === "unchanged") return `已检查，${subscription.sourceCount} 个源无变化`;
  if (result.status === "created" || result.status === "updated") {
    const counts = result.counts ?? {};
    const parts = [
      counts.added ? `新增 ${counts.added}` : "",
      counts.updated ? `更新 ${counts.updated}` : "",
      counts.removed ? `移除 ${counts.removed}` : "",
      counts.conflicts ? `URL 冲突 ${counts.conflicts}` : "",
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : "检查完成";
  }
  return "等待检查";
}

export function SubscriptionPanel({ runtime = defaultSubscriptionRuntime, Dialog = AnimatedDialog }) {
  const subscriptions = useSubscriptionsStore((state) => state.subscriptions);
  const addSubscription = useSubscriptionsStore((state) => state.addSubscription);
  const updateSubscription = useSubscriptionsStore((state) => state.updateSubscription);
  const setEnabled = useSubscriptionsStore((state) => state.setSubscriptionEnabled);
  const removeSubscription = useSubscriptionsStore((state) => state.removeSubscription);
  const setVideoSources = useSettingsStore((state) => state.setVideoSources);
  const [editor, setEditor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: "", url: "" });
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkingAll, setCheckingAll] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeToSubscriptionEvents((event) => {
      if (!mountedRef.current) return;
      if (event.type === "subscription.error") setNotice(event.error);
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, []);

  function openEditor(subscription = null) {
    setEditor(subscription?.id ?? "new");
    setForm({ name: subscription?.name ?? "", url: subscription?.url ?? "" });
    setFormError("");
  }

  function closeEditor() {
    setEditor(null);
    setFormError("");
  }

  function submitEditor(event) {
    event.preventDefault();
    try {
      if (editor === "new") addSubscription(form);
      else updateSubscription(editor, form);
      closeEditor();
      setNotice("订阅已保存，可点击“检查”导入数据源");
    } catch (error) {
      setFormError(toSubscriptionErrorMessage(error));
    }
  }

  async function handleCheck(id) {
    try {
      const result = await runtime.checkSubscription(id);
      if (mountedRef.current && result?.error) setNotice(result.error);
    } catch (error) {
      if (mountedRef.current && !["SUBSCRIPTION_NOT_FOUND", "SUBSCRIPTION_STALE", "SUBSCRIPTION_REMOVED", "SUBSCRIPTION_DISABLED"].includes(error?.code)) {
        setNotice(toSubscriptionErrorMessage(error));
      }
    }
  }

  async function handleCheckAll() {
    if (checkingAll) return;
    setCheckingAll(true);
    try {
      const results = await runtime.checkAllSubscriptions();
      if (!mountedRef.current) return;
      const failed = results.filter((result) => result?.result === "error" || result?.error).length;
      const skipped = results.filter((result) => result?.result === "skipped").length;
      const succeeded = results.length - failed - skipped;
      const summary = failed
        ? `检查完成：成功 ${succeeded} 个，失败 ${failed} 个；失败项保留上次有效内容`
        : `全部启用的订阅已检查，成功 ${succeeded} 个`;
      setNotice(skipped ? `${summary}；已跳过 ${skipped} 个途中修改或取消的订阅` : summary);
    } catch (error) {
      if (mountedRef.current) setNotice(toSubscriptionErrorMessage(error));
    } finally {
      if (mountedRef.current) setCheckingAll(false);
    }
  }

  function confirmDelete(removeSources) {
    if (!deleteTarget) return;
    const videoSources = useSettingsStore.getState().videoSources;
    setVideoSources(detachSubscriptionSources(videoSources, deleteTarget.id, removeSources));
    removeSubscription(deleteTarget.id);
    setNotice(removeSources ? "订阅及其导入的视频源已移除" : "订阅已取消，已导入源保留为手动源");
    setDeleteTarget(null);
  }

  const enabledCount = subscriptions.filter((item) => item.enabled).length;

  return (
    <div className="mt-5 rounded-xl border border-line bg-surface-light p-3 sm:p-4" aria-labelledby="subscription-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="subscription-heading" className="text-sm font-semibold">数据源订阅</h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            从 LibreTV、DecoTV 或 NextTV 配置 URL 批量导入源，仅手动检查，最多 50 个订阅。
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" className="ui-button min-h-10 px-3 text-xs" onClick={handleCheckAll} disabled={checkingAll || enabledCount === 0}>
            <MaterialSymbolsRefreshRounded className={`text-base ${checkingAll ? "animate-spin" : ""}`} aria-hidden="true" />
            {checkingAll ? "检查中" : "全部检查"}
          </button>
          <button type="button" className="ui-button ui-button-primary min-h-10 px-3 text-xs" onClick={() => openEditor()}>
            <MaterialSymbolsAdd className="text-base" aria-hidden="true" />
            添加订阅
          </button>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">{notice}</p>
      {notice && <p className="mt-3 rounded-lg bg-primary-soft px-3 py-2 text-xs leading-5 text-primary-dark">{notice}</p>}

      {subscriptions.length === 0 ? (
        <p className="mt-4 rounded-lg bg-background-light px-3 py-4 text-center text-xs text-muted">
          尚未添加订阅。添加后点击“检查”，已导入源会与手动源分开管理。
        </p>
      ) : (
        <ul className="mt-3 space-y-2" aria-label="数据源订阅列表">
          {subscriptions.map((subscription) => (
            <li key={subscription.id} className="rounded-lg border border-line bg-background-light p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 basis-52">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold">{subscription.name}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${subscription.enabled ? "bg-primary-soft text-primary-dark" : "bg-surface-active text-muted"}`}>
                      {subscription.enabled ? "已启用" : "已停用"}
                    </span>
                  </div>
                  <p className="mt-0.5 break-all text-xs text-muted">{subscription.url}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <button type="button" className="ui-icon-button size-9" aria-label={`检查订阅 ${subscription.name}`} title="立即检查" disabled={subscription.checking || !subscription.enabled} onClick={() => handleCheck(subscription.id)}>
                    <MaterialSymbolsRefreshRounded className={`text-lg ${subscription.checking ? "animate-spin" : ""}`} aria-hidden="true" />
                  </button>
                  <button type="button" className="ui-icon-button size-9" aria-label={`编辑订阅 ${subscription.name}`} title="编辑订阅" onClick={() => openEditor(subscription)}>
                    <MaterialSymbolsEditSquareOutline className="text-lg" aria-hidden="true" />
                  </button>
                  <button type="button" className="ui-icon-button size-9 hover:text-danger" aria-label={`取消订阅 ${subscription.name}`} title="取消订阅" onClick={() => setDeleteTarget(subscription)}>
                    <MaterialSymbolsDeleteOutlineRounded className="text-lg" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span>{subscription.sourceCount} 个源</span>
                <span>上次检查：{formatTime(subscription.lastCheckedAt)}</span>
                {subscription.consecutiveFailures > 0 && <span className="text-danger">连续失败 {subscription.consecutiveFailures} 次</span>}
              </div>
              <p className={`mt-1 text-xs leading-5 ${subscription.lastError ? "text-danger" : "text-muted"}`}>{resultText(subscription)}</p>
              <label className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--color-primary)]"
                  checked={subscription.enabled}
                  onChange={(event) => setEnabled(subscription.id, event.target.checked)}
                />
                参与全部检查
              </label>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        isOpen={Boolean(editor)}
        onClose={closeEditor}
        label={editor === "new" ? "添加数据源订阅" : "编辑数据源订阅"}
        initialFocusSelector="#subscription-url"
        closeOnBackdrop={false}
        overlayClassName="fixed inset-0 z-[60] flex items-end justify-center bg-overlay px-2 pt-4 backdrop-blur-sm sm:items-center sm:p-4"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-lg flex-col overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-surface-light p-5 text-ink shadow-floating sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{editor === "new" ? "添加数据源订阅" : "编辑数据源订阅"}</h3>
          <button type="button" className="ui-icon-button size-9" aria-label={editor === "new" ? "关闭添加订阅" : "关闭编辑订阅"} onClick={closeEditor}>
            <MaterialSymbolsCloseRounded className="text-lg" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={submitEditor} className="mt-4 space-y-4">
          <div>
            <label htmlFor="subscription-name" className="mb-1.5 block text-sm font-medium">名称（可选）</label>
            <input id="subscription-name" name="name" className={fieldClassName} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} maxLength={64} placeholder="例如：我的资源站合集" />
          </div>
          <div>
            <label htmlFor="subscription-url" className="mb-1.5 block text-sm font-medium">配置 URL</label>
            <input id="subscription-url" name="url" type="url" required className={fieldClassName} value={form.url} onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))} maxLength={2048} placeholder="https://example.com/config.json" />
            <p className="mt-1 text-xs leading-5 text-muted">支持 sources、api_site、videoSources 或源数组；仅允许公开 HTTP(S) 地址。</p>
          </div>
          {formError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="ui-button" onClick={closeEditor}>取消</button>
            <button type="submit" className="ui-button ui-button-primary">保存订阅</button>
          </div>
        </form>
      </Dialog>

      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        label="取消数据源订阅"
        overlayClassName="fixed inset-0 z-[60] flex items-end justify-center bg-overlay px-2 pt-4 backdrop-blur-sm sm:items-center sm:p-4"
        className="max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-surface-light p-5 text-ink shadow-floating sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold">取消订阅「{deleteTarget?.name}」？</h3>
          <button type="button" className="ui-icon-button size-9 shrink-0" aria-label="关闭取消订阅确认" onClick={() => setDeleteTarget(null)}>
            <MaterialSymbolsCloseRounded className="text-lg" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted">你可以保留已导入的视频源并转为手动源，也可以同时移除该订阅导入的所有视频源。</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="ui-button" onClick={() => setDeleteTarget(null)}>返回</button>
          <button type="button" className="ui-button" onClick={() => confirmDelete(false)}>保留已导入源</button>
          <button type="button" className="ui-button bg-danger text-on-danger hover:bg-danger/85" onClick={() => confirmDelete(true)}>移除订阅及来源</button>
        </div>
      </Dialog>
    </div>
  );
}
