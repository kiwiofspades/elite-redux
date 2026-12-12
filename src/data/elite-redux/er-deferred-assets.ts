/*
 * SPDX-FileCopyrightText: 2024-2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { BattleScene } from "#app/battle-scene";
import { getErBiomeBackgroundTextureKeys } from "#data/elite-redux/er-biome-backgrounds";
import { BiomeId } from "#enums/biome-id";
import { ER_BIOME_SHOP_KEEPERS, KEEPER_BY_BIOME } from "#ui/biome-shop-ui-handler";
import { enumValueToKey, getEnumValues } from "#utils/enums";
import { getCachedUrl } from "#utils/fetch-utils";
import Phaser from "phaser";

/** Starting biomes whose hand-painted ER time-of-day variants stay in the initial preload. */
export const ER_BOOT_BIOMES = new Set<BiomeId>([BiomeId.TOWN, BiomeId.PLAINS]);

/** Shopkeepers for the starting biomes (all others load on-demand / post-title). */
export const ER_BOOT_SHOP_KEEPERS = new Set<string>(
  [KEEPER_BY_BIOME[BiomeId.TOWN], KEEPER_BY_BIOME[BiomeId.PLAINS]].filter((k): k is string => Boolean(k)),
);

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

const inflightBiomeBgs = new Set<string>();

/** Ensures a deferred ER hand-painted biome background is loaded, calling `onReady` once available. */
export function ensureErBiomeBackgroundLoaded(scene: BattleScene, textureKey: string, onReady?: () => void): void {
  if (scene.textures.exists(textureKey)) {
    onReady?.();
    return;
  }
  if (onReady) {
    scene.load.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}image-${textureKey}`, () => {
      if (scene.textures.exists(textureKey)) {
        onReady();
      }
    });
  }
  if (inflightBiomeBgs.has(textureKey)) {
    return;
  }
  inflightBiomeBgs.add(textureKey);
  scene.load.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}image-${textureKey}`, () => {
    inflightBiomeBgs.delete(textureKey);
  });
  scene.load.image(textureKey, getCachedUrl(`images/arenas/${textureKey}.png`));
  if (!scene.load.isLoading()) {
    scene.load.start();
  }
}

const inflightShopKeepers = new Set<string>();

/** Ensures a deferred Biome Market shopkeeper trainer atlas is loaded, calling `onReady` once available. */
export function ensureBiomeShopKeeperLoaded(scene: BattleScene, keeperKey: string, onReady?: () => void): void {
  if (scene.textures.exists(keeperKey)) {
    onReady?.();
    return;
  }
  if (onReady) {
    scene.load.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}atlasjson-${keeperKey}`, () => {
      if (scene.textures.exists(keeperKey)) {
        onReady();
      }
    });
  }
  if (inflightShopKeepers.has(keeperKey)) {
    return;
  }
  inflightShopKeepers.add(keeperKey);
  scene.load.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}atlasjson-${keeperKey}`, () => {
    inflightShopKeepers.delete(keeperKey);
  });
  scene.load.atlas(
    keeperKey,
    getCachedUrl(`images/trainer/${keeperKey}.png`),
    getCachedUrl(`images/trainer/${keeperKey}.json`),
  );
  if (!scene.load.isLoading()) {
    scene.load.start();
  }
}

let evoBgQueued = false;

/**
 * Queues `evo_bg.mp4` (4.7 MB) with the required `crossOrigin = "anonymous"` WebGL
 * CORS fix once the title screen is up (instead of blocking initial boot).
 */
export function ensureEvoBgLoaded(scene: Phaser.Scene): void {
  if (evoBgQueued || scene.cache.video.exists("evo_bg")) {
    return;
  }
  evoBgQueued = true;
  scene.load.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}video-evo_bg`, () => {
    const evoBg = scene.cache.video.get("evo_bg");
    if (evoBg) {
      evoBg.crossOrigin = "anonymous";
    }
  });
  scene.load.video("evo_bg", getCachedUrl("images/effects/evo_bg.mp4"), true);
  if (!scene.load.isLoading()) {
    scene.load.start();
  }
}

/**
 * Creates the `evo_bg` Phaser Video object safely even if the background prefetch
 * has not finished yet (streams directly via `loadURL(..., "anonymous")` fallback).
 */
export function createEvoBgVideo(scene: Phaser.Scene): Phaser.GameObjects.Video {
  if (scene.cache.video.exists("evo_bg")) {
    const cached = scene.cache.video.get("evo_bg");
    if (cached) {
      cached.crossOrigin = "anonymous";
    }
    return scene.add.video(0, 0, "evo_bg");
  }
  const video = scene.add.video(0, 0);
  video.loadURL(getCachedUrl("images/effects/evo_bg.mp4"), true, "anonymous");
  return video;
}

let postTitlePrefetchStarted = false;

/**
 * Gently prefetches deferred non-title assets in small paced batches AFTER the
 * title screen is already visible and interactive, so normal gameplay never waits
 * while initial load stays blazing fast.
 */
export function startDeferredPostTitlePreload(scene: BattleScene): void {
  if (postTitlePrefetchStarted || import.meta.env?.MODE === "test") {
    return;
  }
  postTitlePrefetchStarted = true;

  // Build queue: non-starting ER biome variants + non-starting shopkeepers + evo_bg
  type Task = { kind: "image"; key: string; url: string } | { kind: "atlas"; key: string; png: string; json: string };
  const tasks: Task[] = [];
  const seenImages = new Set<string>();

  for (const bt of getEnumValues(BiomeId)) {
    if (bt === BiomeId.END || ER_BOOT_BIOMES.has(bt)) {
      continue;
    }
    const rawKey = enumValueToKey(BiomeId, bt);
    if (!rawKey) {
      continue;
    }
    const btKey = rawKey.toLowerCase();
    for (const bgKey of getErBiomeBackgroundTextureKeys(bt)) {
      if (bgKey !== `${btKey}_bg` && !seenImages.has(bgKey)) {
        seenImages.add(bgKey);
        tasks.push({ kind: "image", key: bgKey, url: getCachedUrl(`images/arenas/${bgKey}.png`) });
      }
    }
  }

  for (const keeper of ER_BIOME_SHOP_KEEPERS) {
    if (!ER_BOOT_SHOP_KEEPERS.has(keeper)) {
      tasks.push({
        kind: "atlas",
        key: keeper,
        png: getCachedUrl(`images/trainer/${keeper}.png`),
        json: getCachedUrl(`images/trainer/${keeper}.json`),
      });
    }
  }

  const BATCH_SIZE = 10;
  let index = 0;

  const pump = (): void => {
    if (!scene.sys?.isActive?.()) {
      return;
    }
    // Never contend with active sprite / battle loads
    if (scene.load.isLoading()) {
      setTimeout(pump, 400);
      return;
    }
    if (index >= tasks.length) {
      ensureEvoBgLoaded(scene);
      return;
    }
    let queued = 0;
    while (index < tasks.length && queued < BATCH_SIZE) {
      const task = tasks[index++];
      if (scene.textures.exists(task.key)) {
        continue;
      }
      if (task.kind === "image") {
        scene.load.image(task.key, task.url);
      } else {
        scene.load.atlas(task.key, task.png, task.json);
      }
      queued++;
    }
    if (queued > 0) {
      scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
        setTimeout(pump, 250);
      });
      scene.load.start();
    } else {
      setTimeout(pump, 100);
    }
  };

  // Start after a brief settle window so login / title BGM / save check run completely uncontested
  setTimeout(pump, 1200);
}
