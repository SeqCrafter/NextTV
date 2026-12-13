"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useThemeStore } from "@/store/useThemeStore";
import {
  MaterialSymbolsCheckRounded,
  MaterialSymbolsDarkModeOutlineRounded,
  MaterialSymbolsLightModeOutlineRounded,
  MaterialSymbolsMonitorOutlineRounded,
} from "@/components/icons";

const THEME_OPTIONS = [
  { value: "light", label: "浅色模式", Icon: MaterialSymbolsLightModeOutlineRounded },
  { value: "dark", label: "深色模式", Icon: MaterialSymbolsDarkModeOutlineRounded },
  { value: "system", label: "跟随系统", Icon: MaterialSymbolsMonitorOutlineRounded },
];

export function ThemeToggle() {
  const mode = useThemeStore((state) => state.mode);
  const setMode = useThemeStore((state) => state.setMode);
  const [open, setOpen] = useState(false);
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [activeIndex, setActiveIndex] = useState(2);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const menuId = useId();
  const displayMode = hydrated ? mode : "system";
  const currentOption = THEME_OPTIONS.find((option) => option.value === displayMode) || THEME_OPTIONS[2];
  const CurrentIcon = currentOption.Icon;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const handleFocusIn = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  function closeMenu(returnFocus = false) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function openMenu() {
    const selectedIndex = THEME_OPTIONS.findIndex((option) => option.value === mode);
    setActiveIndex(selectedIndex < 0 ? 2 : selectedIndex);
    setOpen(true);
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      const offset = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + offset + THEME_OPTIONS.length) % THEME_OPTIONS.length);
      return;
    }
    if (open && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const value = THEME_OPTIONS[activeIndex]?.value;
      if (value) {
        setMode(value);
        closeMenu(true);
      }
    }
  }

  function handleMenuKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    if (event.key === "Tab") {
      closeMenu();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    event.preventDefault();
    let nextIndex = activeIndex;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = THEME_OPTIONS.length - 1;
    if (event.key === "ArrowDown") nextIndex = (activeIndex + 1) % THEME_OPTIONS.length;
    if (event.key === "ArrowUp") nextIndex = (activeIndex - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    setActiveIndex(nextIndex);
  }

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`主题外观，当前为${currentOption.label}`}
        title={`主题：${currentOption.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={handleTriggerKeyDown}
        className={`ui-button ui-icon-button border-transparent bg-transparent text-muted btn-press hover:bg-surface-active hover:text-ink ${open ? "bg-primary-soft text-primary-dark" : ""}`}
      >
        <CurrentIcon className="text-xl" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="主题外观"
          onKeyDown={handleMenuKeyDown}
          className="glass-panel dropdown-enter absolute right-0 top-full z-50 mt-2 w-44 rounded-xl p-1.5"
        >
          {THEME_OPTIONS.map(({ value, label, Icon }, index) => {
            const selected = mode === value;
            return (
              <button
                key={value}
                ref={(element) => { optionRefs.current[index] = element; }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={activeIndex === index ? 0 : -1}
                onClick={() => {
                  setMode(value);
                  closeMenu(true);
                }}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm transition-colors cursor-pointer ${selected ? "bg-primary-soft text-primary-dark font-semibold" : "text-ink hover:bg-surface-active"}`}
              >
                <Icon className="text-lg shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{label}</span>
                {selected && <MaterialSymbolsCheckRounded className="size-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
