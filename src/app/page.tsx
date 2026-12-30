/*
 *                          ☦
 *                  ╔════════════════╗
 *                  ║    IC    XC   ║
 *                  ║   NIKA NIKA   ║
 *                  ╚════════════════╝
 *
 *        ┌──────────────────────────────┐
 *        │                              │
 *        │    ††† KNIGHTS TEMPLAR †††   │
 *        │    KOOLSKULL OPERATING       │
 *        │    SYSTEM III                │
 *        │                              │
 *        │    "Non nobis, Domine,       │
 *        │     non nobis, sed nomini    │
 *        │     tuo da gloriam."         │
 *        │                              │
 *        └──────────────────────────────┘
 *
 *   K-OS III DESKTOP SHELL
 *   Boot sequence → Desktop with icons → Windowed apps
 *
 *   Saint Benedict, protect this house of code.
 *   Holy Angels, keep every window in good order.
 */

"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { BootSequence } from "@/components/os/BootSequence";
import { MialienMintAd } from "@/components/os/MialienMintAd";
import { Desktop } from "@/components/os/Desktop";
import { Taskbar } from "@/components/os/Taskbar";
import { AppWindow } from "@/components/os/AppWindow";
import type { WindowState } from "@/components/os/AppWindow";
import { DatamoshpitApp } from "@/components/apps/DatamoshpitApp";
import { BibleReader } from "@/components/apps/bible/BibleReader";
import { GameMenu } from "@/components/apps/games/GameMenu";
import { KoolDrawApp } from "@/components/apps/kooldraw/KoolDrawApp";
import { ManualApp } from "@/components/apps/manual/ManualApp";
import { StardrainWikiApp } from "@/components/apps/stardrain-wiki/StardrainWikiApp";
import TilemapApp from "@/components/apps/tilemap/TilemapApp";
import ShotlistApp from "@/components/apps/shotlist/ShotlistApp";
import { SkullTextApp } from "@/components/apps/skulltext/SkullTextApp";
import { AccountApp } from "@/components/apps/account/AccountApp";
import { KOSBrowserApp } from "@/components/apps/browser/KOSBrowserApp";
import { PRODEVApp } from "@/components/apps/prodev/PRODEVApp";
import { KChatApp, type KChatLaunchOpts } from "@/components/apps/chat/KChatApp";
import { EducationApp } from "@/components/apps/education/EducationApp";
import SkullMashApp from "@/components/apps/skullmash/SkullMashApp";
import { NodeMapApp } from "@/components/apps/nodemap/NodeMapApp";
import { StanceApp } from "@/components/apps/stance/StanceApp";
import { NotesApp } from "@/components/apps/notes/NotesApp";
// From master: shell apps
import { ThrashPhoneShell } from "@/components/apps/thrash-tracker/ThrashPhoneShell";
import { BackstageWikiApp } from "@/components/apps/backstage-wiki/BackstageWikiApp";
import { UpdatesApp } from "@/components/apps/updates/UpdatesApp";
import { IdentityApp } from "@/components/apps/identity/IdentityApp";
import { StudioApp } from "@/components/apps/studio/StudioApp";
import { ProdevApp as ProdevBoardApp } from "@/components/apps/prodev/ProdevBoardApp";
import { PicoTrackerApp } from "@/components/apps/picotracker/PicoTrackerApp";
import { ShellTerminal } from "@/components/os/ShellTerminal";
import { assetUrl } from "@/lib/assets";
import {
  appIdFor,
  markKosShell,
  restorePendingFromStorage,
  subscribeKos,
} from "@/lib/os/kos-nav";
import {
  defaultInstalledIds,
  readInstalledIds,
  writeInstalledIds,
} from "@/lib/os/shell/catalog";
import { AppManagerApp } from "@/components/apps/appmanager/AppManagerApp";
import { DiscographyApp } from "@/components/apps/discography/DiscographyApp";
import { AlbumArtApp } from "@/components/apps/discography/AlbumArtApp";
import { ArtGalleryApp } from "@/components/apps/artgallery/ArtGalleryApp";
import { CartApp } from "@/components/apps/cart/CartApp";
import { MarketplaceApp } from "@/components/apps/marketplace/MarketplaceApp";
import { NftMintApp } from "@/components/apps/nftmint/NftMintApp";
import { CreativeWorkflowProvider } from "@/lib/creative";
import { HAS_ACCOUNT, HAS_BACKEND } from "@/lib/buildFlags";
import { APP_CATALOG, availableCatalog, isCoreApp, type AppId } from "@/lib/apps/catalog";
import { canLaunchApp, installApp, isInstalled, recordAppOpen } from "@/lib/apps/installStore";
import { isKnownAppId } from "@/lib/apps/catalog";
import { appIdFromPathname } from "@/lib/apps/paths";
import { getAlbum, webampTracks, type MusicAlbum } from "@/lib/discography";

const WebampOverlay = dynamic(
  () => import("@/components/apps/discography/WebampOverlay").then((m) => m.WebampOverlay),
  { ssr: false },
);

import { usageClockBlur, usageClockFocus } from "@/lib/apps/usageClock";
import { syncActivityToAccount } from "@/lib/apps/activitySync";

type LaunchOpts =
  | KChatLaunchOpts
  | { rail: "wallet" | "matrix"; peerHandle: string }
  | { sequenceId: number }
  | { projectId: number }
  | { albumSlug: string };
// PicoTracker (master) is mounted below; deploy branch had it commented out.

interface OpenWindow {
  id: string;
  appId: AppId;
  title: string;
  state: WindowState;
  zIndex: number;
}

/** Window defaults from the versioned app catalog (single source of truth). */
const APP_DEFAULTS: Record<AppId, { title: string; width: number; height: number }> =
  Object.fromEntries(
    APP_CATALOG.map((p) => [
      p.id,
      {
        title: p.defaultWindow.title,
        width: p.defaultWindow.width,
        height: p.defaultWindow.height,
      },
    ]),
  ) as Record<AppId, { title: string; width: number; height: number }>;

/** No local-only mode exists for these — entirely useless without /api/*. */
const BACKEND_ONLY_APPS = new Set<AppId>(
  APP_CATALOG.filter((p) => p.requiresCloud).map((p) => p.id),
);

let windowCounter = 0;

export default function KoolskullOS() {
  const [booting, setBooting] = useState(true);
  const [windows, setWindows] = useState<OpenWindow[]>([]);
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>(null);
  const [nextZIndex, setNextZIndex] = useState(1);
  const [chatLaunch, setChatLaunch] = useState<KChatLaunchOpts | undefined>(undefined);
  const [shotlistLaunch, setShotlistLaunch] = useState<{ sequenceId: number } | undefined>(undefined);
  const [kooldrawLaunch, setKooldrawLaunch] = useState<{ projectId: number } | undefined>(undefined);
  const [appManagerHighlight, setAppManagerHighlight] = useState<string | null>(null);
  const [currentAlbum, setCurrentAlbum] = useState<MusicAlbum | null>(null);
  const [showWebamp, setShowWebamp] = useState(false);
  // Master's shell install list (ShellTerminal). PicoTracker starts uninstalled there.
  const [installedIds, setInstalledIds] = useState<string[]>(defaultInstalledIds);

  useEffect(() => {
    setInstalledIds(readInstalledIds());
  }, []);

  const installShellApp = useCallback((appId: string) => {
    setInstalledIds((prev) => {
      if (prev.includes(appId)) return prev;
      const next = [...prev, appId];
      writeInstalledIds(next);
      return next;
    });
    // Keep the App Manager install store in step so the desktop icon appears.
    if (isKnownAppId(appId) && !isInstalled(appId)) installApp(appId);
  }, []);

  const launchApp = useCallback((appId: string, launchOpts?: LaunchOpts) => {
    let id = appId as AppId;
    // Legacy id from earlier thin implementation
    if ((appId as string) === "app-manager") id = "appmanager";

    if (!HAS_BACKEND && BACKEND_ONLY_APPS.has(id) && !(id === "account" && HAS_ACCOUNT)) return;

    // Not installed → open App Manager with that package highlighted
    if (!canLaunchApp(id) && id !== "appmanager") {
      setAppManagerHighlight(id);
      id = "appmanager";
    }

    const defaults = APP_DEFAULTS[id];
    if (!defaults) return;

    recordAppOpen(id);
    if (id !== "appmanager") {
      void syncActivityToAccount();
    }

    if (id === "chat" && launchOpts) {
      setChatLaunch(launchOpts as KChatLaunchOpts | { rail: "wallet" | "matrix"; peerHandle: string });
    }
    if (id === "shotlist" && launchOpts && "sequenceId" in launchOpts) {
      setShotlistLaunch(launchOpts);
    }
    if (id === "kooldraw" && launchOpts && "projectId" in launchOpts) {
      setKooldrawLaunch(launchOpts);
    }

    // Album art: close/reopen so the cover matches the newly selected album
    // (live OS handleSelectAlbum). Skip the "already open → focus" path.
    if (id === "albumart") {
      const slug =
        launchOpts && "albumSlug" in launchOpts ? launchOpts.albumSlug : currentAlbum?.id;
      const album = getAlbum(slug) ?? currentAlbum;
      if (album) setCurrentAlbum(album);
      windowCounter++;
      const windowId = `${id}-${windowCounter}`;
      const artDefaults = APP_DEFAULTS.albumart;
      const newWindow: OpenWindow = {
        id: windowId,
        appId: id,
        title: album ? album.title : artDefaults.title,
        state: {
          x: Math.max(50, Math.floor(typeof window !== "undefined" ? window.innerWidth / 2 + 80 : 400)),
          y: 80,
          width: artDefaults.width,
          height: artDefaults.height,
          isMinimized: false,
          isMaximized: false,
        },
        zIndex: nextZIndex,
      };
      setWindows((prev) => [...prev.filter((w) => w.appId !== "albumart"), newWindow]);
      setFocusedWindowId(windowId);
      usageClockFocus(id);
      setNextZIndex((z) => z + 1);
      return;
    }

    // If app is already open, focus it
    const existing = windows.find((w) => w.appId === id);
    if (existing) {
      setFocusedWindowId(existing.id);
      usageClockFocus(id);
      setNextZIndex((z) => z + 1);
      setWindows((prev) =>
        prev.map((w) =>
          w.id === existing.id
            ? { ...w, zIndex: nextZIndex, state: { ...w.state, isMinimized: false } }
            : w,
        ),
      );
      return;
    }

    windowCounter++;
    const windowId = `${id}-${windowCounter}`;

    const newWindow: OpenWindow = {
      id: windowId,
      appId: id,
      title: defaults.title,
      state: {
        x: 0,
        y: 0,
        width: defaults.width,
        height: defaults.height,
        isMinimized: false,
        isMaximized: true,
      },
      zIndex: nextZIndex,
    };

    setWindows((prev) => [...prev, newWindow]);
    setFocusedWindowId(windowId);
    usageClockFocus(id);
    setNextZIndex((z) => z + 1);
  }, [windows, nextZIndex, currentAlbum]);

  const focusWindow = useCallback((id: string) => {
    setFocusedWindowId(id);
    const win = windows.find((w) => w.id === id);
    if (win) usageClockFocus(win.appId);
    setNextZIndex((z) => {
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, zIndex: z } : w)),
      );
      return z + 1;
    });
  }, [windows]);

  const closeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
    setFocusedWindowId((prev) => {
      if (prev !== id) return prev;
      const remaining = windows.filter((w) => w.id !== id);
      if (remaining.length === 0) {
        usageClockBlur();
        return null;
      }
      remaining.sort((a, b) => b.zIndex - a.zIndex);
      usageClockFocus(remaining[0].appId);
      return remaining[0].id;
    });
  }, [windows]);

  const updateWindowState = useCallback((id: string, state: WindowState) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, state } : w)),
    );
    if (state.isMinimized) {
      setFocusedWindowId((prev) => (prev === id ? null : prev));
    }
  }, []);

  const handleTaskbarClick = useCallback((id: string) => {
    const win = windows.find((w) => w.id === id);
    if (!win) return;

    if (win.id === focusedWindowId && !win.state.isMinimized) {
      updateWindowState(id, { ...win.state, isMinimized: true });
    } else if (win.state.isMinimized) {
      updateWindowState(id, { ...win.state, isMinimized: false });
      focusWindow(id);
    } else {
      focusWindow(id);
    }
  }, [windows, focusedWindowId, updateWindowState, focusWindow]);

  const showDesktop = useCallback(() => {
    setWindows((prev) =>
      prev.map((w) => ({ ...w, state: { ...w.state, isMinimized: true } })),
    );
    setFocusedWindowId(null);
  }, []);

  const openedFolder = useRef(false);
  useEffect(() => {
    if (booting || openedFolder.current) return;
    openedFolder.current = true;
    const id = appIdFromPathname(window.location.pathname);
    if (!id || !availableCatalog().some((app) => app.id === id)) return;
    if (!isCoreApp(id) && !isInstalled(id)) installApp(id);
    launchApp(id);
  }, [booting, launchApp]);

  // Master's in-OS kos:// links ask the shell to open the destination app.
  const kosRestored = useRef(false);
  useEffect(() => {
    markKosShell();
    if (!kosRestored.current) {
      kosRestored.current = true;
      const stored = restorePendingFromStorage();
      if (stored) launchApp(appIdFor(stored));
    }
    return subscribeKos((target) => launchApp(appIdFor(target)));
  }, [launchApp]);

  if (booting) {
    return <BootSequence onComplete={() => setBooting(false)} />;
  }

  return (
    <CreativeWorkflowProvider onLaunchApp={launchApp}>
      <MialienMintAd />
      <div
        className="w-full h-full relative overflow-hidden"
        style={{ backgroundColor: "#000000" }}
      >
        <Desktop onLaunchApp={launchApp} shellInstalledIds={installedIds} />

        {windows.map((win) => (
          <AppWindow
            key={win.id}
            id={win.id}
            title={win.title}
            state={win.state}
            zIndex={win.zIndex}
            isFocused={win.id === focusedWindowId}
            onFocus={() => focusWindow(win.id)}
            onStateChange={(state) => updateWindowState(win.id, state)}
            onClose={() => closeWindow(win.id)}
          >
            {win.appId === "datamoshpit" && (
              <DatamoshpitApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "bible" && <BibleReader />}
            {win.appId === "games" && <GameMenu />}
            {win.appId === "kooldraw" && (
              <KoolDrawApp isFocused={win.id === focusedWindowId} launchProjectId={kooldrawLaunch?.projectId} />
            )}
            {win.appId === "manual" && <ManualApp />}
            {win.appId === "appmanager" && (
              <AppManagerApp
                highlightAppId={appManagerHighlight}
                onOpenApp={(id) => {
                  setAppManagerHighlight(null);
                  launchApp(id);
                }}
              />
            )}
            {win.appId === "stardrain-wiki" && <StardrainWikiApp />}
            {win.appId === "tilemap" && (
              <TilemapApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "shotlist" && (
              <ShotlistApp
                isFocused={win.id === focusedWindowId}
                launchSequenceId={shotlistLaunch?.sequenceId}
                onOpenKoolDrawProject={(projectId) => launchApp("kooldraw", { projectId })}
              />
            )}
            {win.appId === "skulltext" && (
              <SkullTextApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "skullmash" && (
              <SkullMashApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "education" && <EducationApp />}
            {win.appId === "nodemap" && (
              <NodeMapApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "stance" && <StanceApp />}
            {win.appId === "notes" && (
              <NotesApp isFocused={win.id === focusedWindowId} />
            )}
            {win.appId === "account" && <AccountApp />}
            {win.appId === "browser" && (
              <KOSBrowserApp
                onMessage={(opts) => launchApp("chat", opts)}
              />
            )}
            {win.appId === "prodev" && (
              <PRODEVApp onOpenShotlistSequence={(sequenceId) => launchApp("shotlist", { sequenceId })} />
            )}
            {win.appId === "chat" && <KChatApp launch={chatLaunch} />}
            {win.appId === "discography" && (
              <DiscographyApp
                onAlbumClick={(album) => {
                  setCurrentAlbum(album);
                  setShowWebamp(true);
                  launchApp("albumart", { albumSlug: album.id });
                }}
                onOpenCart={() => launchApp("cart")}
              />
            )}
            {win.appId === "albumart" && (
              <AlbumArtApp album={currentAlbum} isMaximized={win.state.isMaximized} />
            )}
            {win.appId === "artgallery" && (
              <ArtGalleryApp
                onOpenCart={() => launchApp("cart")}
                onOpenMarketplace={() => launchApp("marketplace")}
              />
            )}
            {win.appId === "cart" && <CartApp />}
            {win.appId === "marketplace" && <MarketplaceApp />}
            {win.appId === "nftmint" && <NftMintApp />}
            {win.appId === "thrash-tracker" && (
              <ThrashPhoneShell isFocused={win.id === focusedWindowId} embedded />
            )}
            {win.appId === "updates" && <UpdatesApp />}
            {win.appId === "backstage-wiki" && <BackstageWikiApp />}
            {win.appId === "identity" && <IdentityApp />}
            {win.appId === "studio" && <StudioApp />}
            {win.appId === "prodev-board" && <ProdevBoardApp />}
            {win.appId === "picotracker" && (
              <PicoTrackerApp isFocused={win.id === focusedWindowId} />
            )}
          </AppWindow>
        ))}

        {showWebamp && currentAlbum && (
          <WebampOverlay
            key={currentAlbum.id}
            tracks={webampTracks(currentAlbum)}
            onClose={() => setShowWebamp(false)}
          />
        )}

        <Taskbar
          windows={windows.map((w) => ({
            id: w.id,
            title: w.title,
            isMinimized: w.state.isMinimized,
          }))}
          focusedId={focusedWindowId}
          onWindowClick={handleTaskbarClick}
          onShowDesktop={showDesktop}
          onLaunchApp={launchApp}
          webampOpen={showWebamp}
          onWebampClick={() => {
            if (showWebamp) setShowWebamp(false);
            else if (currentAlbum) setShowWebamp(true);
          }}
        />

        <ShellTerminal
          installedIds={installedIds}
          onLaunchApp={launchApp}
          onInstall={installShellApp}
        />

        {/* Screen glitch overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: "url(" + assetUrl("/gifs/screenglitch.gif") + ")",
            backgroundSize: "cover",
            backgroundRepeat: "no-repeat",
            opacity: 0.07,
            zIndex: 999999,
            mixBlendMode: "screen",
          }}
        />
      </div>
    </CreativeWorkflowProvider>
  );
}
