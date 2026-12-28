"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { SalesContactCard, type SalesContactSettings } from "@/components/public/SalesContactCard";
import type { UnitOption } from "@/lib/units";
import type { EnquiryIntent } from "@/lib/types";

export function EnquiryDrawerShell({
  children,
  units,
  settings,
  frontendOnly,
}: {
  children: ReactNode;
  units: UnitOption[];
  settings: SalesContactSettings;
  frontendOnly: boolean;
}) {
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [sourcePath, setSourcePath] = useState("/enquire");
  const [defaultIntent, setDefaultIntent] = useState<EnquiryIntent>("DETAILS");
  const [formKey, setFormKey] = useState(0);
  const closeTimer = useRef<number | null>(null);
  const animationFrame = useRef<number | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  const closeDrawer = useCallback(() => {
    if (animationFrame.current !== null) {
      window.cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
    setDrawerOpen(false);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setDrawerMounted(false);
      closeTimer.current = null;
    }, 300);
  }, []);

  function openDrawer(url: URL) {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    if (animationFrame.current !== null) window.cancelAnimationFrame(animationFrame.current);
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const requestedUnit = url.searchParams.get("unit");
    const hasUnit = Boolean(requestedUnit && units.some((unit) => unit.id === requestedUnit));
    setUnitId(hasUnit ? requestedUnit : null);
    setDefaultIntent(hasUnit ? "VIEWING" : "DETAILS");
    setSourcePath(window.location.pathname);
    setFormKey((key) => key + 1);
    setDrawerMounted(true);
    animationFrame.current = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
      animationFrame.current = null;
    });
  }

  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a");
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
    if (anchor.origin !== window.location.origin) return;

    if (anchor.pathname === "/enquire") {
      event.preventDefault();
      event.stopPropagation();
      openDrawer(new URL(anchor.href));
      return;
    }

    if (drawerOpen) closeDrawer();
  }

  useEffect(() => {
    if (!drawerMounted) {
      if (previousFocus.current?.isConnected) previousFocus.current.focus();
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerMounted]);

  useEffect(() => {
    if (!drawerMounted || !drawerOpen) return;
    closeButton.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;

      const focusable = panel.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerMounted, drawerOpen, closeDrawer]);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    if (animationFrame.current !== null) window.cancelAnimationFrame(animationFrame.current);
  }, []);

  return (
    <div onClickCapture={handleClickCapture}>
      {children}
      {drawerMounted && (
        <div
          className={`fixed inset-0 z-[70] ${drawerOpen ? "" : "pointer-events-none"}`}
          aria-hidden={!drawerOpen}
        >
          <button
            type="button"
            tabIndex={drawerOpen ? 0 : -1}
            aria-label="Close enquiry panel"
            onClick={closeDrawer}
            className={`absolute inset-0 h-full w-full bg-black/65 backdrop-blur-sm transition-opacity duration-300 ${
              drawerOpen ? "opacity-100" : "opacity-0"
            }`}
          />
          <aside
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="enquiry-drawer-title"
            className={`absolute right-0 top-0 flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-[#0F1E2E] shadow-2xl transition-transform duration-300 ease-out ${
              drawerOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#0C1928] px-5 py-4 sm:px-6">
              <div>
                <p className="eyebrow">MIRAI GOLF VIEW</p>
                <h2 id="enquiry-drawer-title" className="display mt-1 text-xl text-white">
                  Talk to our sales team
                </h2>
              </div>
              <button
                ref={closeButton}
                type="button"
                onClick={closeDrawer}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 text-[#C9D6E4] transition-colors hover:bg-white/5 hover:text-white"
                aria-label="Close enquiry panel"
              >
                <span aria-hidden="true">×</span>
              </button>
            </header>
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
              <SalesContactCard
                settings={settings}
                frontendOnly={frontendOnly}
                className="card p-4 sm:p-5"
              />
              <EnquiryForm
                key={formKey}
                sourcePath={sourcePath}
                idPrefix="enquiry-drawer"
                units={units}
                defaultUnitId={unitId}
                defaultIntent={defaultIntent}
                whatsapp={settings.whatsapp}
                frontendOnly={frontendOnly}
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
