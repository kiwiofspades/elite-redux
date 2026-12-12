/*
 * SPDX-FileCopyrightText: 2024-2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { BiomeId } from "#enums/biome-id";
import type Phaser from "phaser";

/** Starting biomes whose full bg + variants + bases + props stay in the blocking boot preload. */
export const ER_BOOT_BIOMES = new Set<BiomeId>([BiomeId.TOWN, BiomeId.PLAINS]);

/** Shopkeepers for the starting biomes (matching KEEPER_BY_BIOME[TOWN/PLAINS] without importing UI handlers). */
export const ER_BOOT_SHOP_KEEPERS = new Set<string>(["baker", "clerk_f"]);

const LEGACY_UI_STORAGE_KEY = "er_ui_theme_legacy";

export type DeferredLegacyUiRecord =
  | { kind: "image"; key: string; url: string }
  | { kind: "spritesheet"; key: string; url: string; size: number }
  | { kind: "atlas"; key: string; pngUrl: string; jsonUrl: string };

const deferredLegacyUiRecords: DeferredLegacyUiRecord[] = [];
let deferredLegacyLoaded = false;

/** Returns true when the player previously enabled Legacy UI theme (so boot preloads `_legacy` assets). */
export function shouldPreloadLegacyUi(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(LEGACY_UI_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Mirrors the active Legacy UI preference into unencrypted localStorage for the next boot preload. */
export function recordLegacyUiPreference(isLegacy: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LEGACY_UI_STORAGE_KEY, isLegacy ? "1" : "0");
    }
  } catch {
    // ignore quota / private-browsing storage failures
  }
}

export function registerDeferredLegacyUiAsset(record: DeferredLegacyUiRecord): void {
  deferredLegacyUiRecords.push(record);
}

/** Loads any skipped `_legacy` UI textures on demand (e.g. if the player toggles Legacy UI in Settings). */
export function loadDeferredLegacyUiAssets(scene: Phaser.Scene): void {
  if (deferredLegacyLoaded || deferredLegacyUiRecords.length === 0) {
    return;
  }
  deferredLegacyLoaded = true;
  let queued = 0;
  for (const rec of deferredLegacyUiRecords) {
    if (scene.textures.exists(rec.key)) {
      continue;
    }
    if (rec.kind === "image") {
      scene.load.image(rec.key, rec.url);
    } else if (rec.kind === "spritesheet") {
      scene.load.spritesheet(rec.key, rec.url, { frameWidth: rec.size, frameHeight: rec.size });
    } else {
      scene.load.atlas(rec.key, rec.pngUrl, rec.jsonUrl);
    }
    queued++;
  }
  if (queued > 0 && !scene.load.isLoading()) {
    scene.load.start();
  }
}
