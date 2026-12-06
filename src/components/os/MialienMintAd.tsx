"use client";

import { useEffect, useState } from "react";
import { getScatterMint } from "@/data/scatter-mints";
import { BRAND } from "@/lib/buildFlags";

const DISMISS_KEY = "mialien-mint-ad-v1";
const MINT_HREF = "/mint/mialien-eth/";
const BOOT_EVENT = "kos-boot-complete";

const mint = getScatterMint("mialien-eth");

function isMintRoute(path: string): boolean {
  const bare = path.replace(/\/+$/, "") || "/";
  return bare === "/mint" || bare.startsWith("/mint/") || bare === "/mints";
}

function rememberDismissed() {
  try {
    sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* private mode still closes for this view */
  }
}

/** Center popup for the Mialien Maker mint. Once a visit, after the boot screen. */
export function MialienMintAd() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (BRAND !== "koolskull" || !mint) return;
    if (isMintRoute(window.location.pathname)) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      /* show it */
    }

    let timer = 0;
    const show = () => {
      timer = window.setTimeout(() => setOpen(true), 400);
    };

    if (document.querySelector("[data-kos-boot]")) {
      window.addEventListener(BOOT_EVENT, show, { once: true });
      return () => {
        window.removeEventListener(BOOT_EVENT, show);
        window.clearTimeout(timer);
      };
    }

    show();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        rememberDismissed();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !mint) return null;

  const dismiss = () => {
    rememberDismissed();
    setOpen(false);
  };

  return (
    <div className="mmad-dim" onClick={dismiss}>
      <style>{AD_CSS}</style>
      <div
        className="mmad"
        role="dialog"
        aria-modal="true"
        aria-label="Mialien Maker mint"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mmad-hero">
          <a href={MINT_HREF} onClick={dismiss}>
            <img className="mmad-banner" src={mint.bannerUrl} alt="Mialien Maker" />
          </a>
          <button className="mmad-x" type="button" aria-label="Close" onClick={dismiss}>
            X
          </button>
        </div>
        <div className="mmad-cmd">
          <img className="mmad-ava" src={mint.avatarUrl} alt="" />
          <div className="mmad-copy">
            <div className="mmad-kicker">MINTING NOW</div>
            <div className="mmad-sub">
              <span className="mmad-wide">KOOLSKULL + REMILIA HOLDERS MINT FREE</span>
              <span className="mmad-narrow">HOLDERS MINT FREE</span>
            </div>
            <div className="mmad-go">KOOLSKULL.COM/MINT/MIALIEN-ETH</div>
          </div>
          <a className="mmad-mint" href={MINT_HREF} onClick={dismiss}>
            MINT
          </a>
        </div>
      </div>
    </div>
  );
}

const AD_CSS = `
.mmad-dim {
  position: fixed;
  inset: 0;
  z-index: 200000;
  background: rgba(0, 0, 0, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.mmad {
  width: min(960px, calc(100vw - 32px));
  max-width: calc(100vw - 16px);
  background: #000;
  border: 1px solid #fff;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: kongtext, var(--dm-font-primary), monospace;
  image-rendering: auto;
}
.mmad-hero { position: relative; width: 100%; min-width: 0; background: #000; }
.mmad-hero a { display: block; min-width: 0; }
.mmad-banner {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 2300 / 950;
  object-fit: cover;
  image-rendering: auto;
}
.mmad-x {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  width: 28px;
  height: 28px;
  border: 1px solid #fff;
  background: #000;
  color: #fff;
  font-family: inherit;
  font-size: 10px;
  line-height: 1;
  padding: 0;
  cursor: pointer;
}
.mmad-cmd {
  display: grid;
  grid-template-columns: 52px 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 10px 12px;
  border-top: 1px solid #fff;
}
.mmad-ava {
  width: 52px;
  height: 52px;
  border: 1px solid #fff;
  object-fit: cover;
  display: block;
  image-rendering: auto;
}
.mmad-kicker {
  font-size: 9px;
  letter-spacing: 1px;
  color: #00ff00;
}
.mmad-sub {
  margin-top: 6px;
  font-size: 8px;
  letter-spacing: 1px;
  color: #bbb;
  line-height: 1.5;
}
.mmad-go {
  margin-top: 6px;
  font-size: 7px;
  letter-spacing: 1px;
  color: #666;
}
.mmad-narrow { display: none; }
.mmad-mint {
  height: 36px;
  min-width: 112px;
  padding: 0 16px;
  border: 1px solid #00ff00;
  background: #00ff00;
  color: #000;
  font-family: inherit;
  font-size: 12px;
  letter-spacing: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  cursor: pointer;
}
@media (max-width: 720px) {
  .mmad-cmd {
    grid-template-columns: 44px 1fr;
    grid-template-areas: "ava copy" "btn btn";
  }
  .mmad-ava { grid-area: ava; width: 44px; height: 44px; }
  .mmad-copy { grid-area: copy; min-width: 0; }
  .mmad-mint { grid-area: btn; width: 100%; }
  .mmad-wide { display: none; }
  .mmad-narrow { display: inline; }
}
`;
