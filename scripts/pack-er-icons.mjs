/*
 * SPDX-FileCopyrightText: 2024-2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * Packs all Elite Redux custom / form / newcomer / shipped fakemon 32x32 menu icons
 * (`assets/images/pokemon/elite-redux/<slug>/icon.png`) into 1024x1024 Phaser 3
 * TexturePacker atlas sheets (`assets/images/er_pokemon_icons_<n>.{png,json}`).
 *
 * Replaces ~1,960+ individual boot HTTP requests with 4 requests (~450 KB total),
 * matching vanilla PokeRogue's `pokemon_icons_1..9` architecture while keeping every
 * per-slug `icon.png` intact as a fallback for newly added mons & the Staff Editor.
 *
 * Usage:
 *   node scripts/pack-er-icons.mjs [--assets-dir assets]
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TILE_W = 32;
const TILE_H = 32;
const COLS = 32;
const MAX_ROWS_PER_SHEET = 32;
const MAX_PER_SHEET = COLS * MAX_ROWS_PER_SHEET; // 1024 icons per 1024x1024 sheet

const args = process.argv.slice(2);
let assetsDir = "assets";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--assets-dir" && args[i + 1]) {
    assetsDir = args[++i];
  }
}

// Identify vanilla base slugs (speciesId < 1026) from ER_SPRITE_MANIFEST so we don't
// bloat the ER custom sheet with vanilla 1..1025 icons already in pokemon_icons_1..9.
const manifestSrc = fs.readFileSync("src/data/elite-redux/er-sprite-manifest.ts", "utf8");
const vanillaSlugs = new Set();
// Supports both verbose JSON objects and compact tuple rows `[speciesId, "SPECIES_...", "slug"]`
for (const m of manifestSrc.matchAll(/"speciesId":\s*(\d+),\s*"speciesConst":\s*"[^"]+",\s*"slug":\s*"([^"]+)"/g)) {
  if (Number(m[1]) < 1026) {
    vanillaSlugs.add(m[2]);
  }
}
for (const m of manifestSrc.matchAll(/\[\s*(\d+)\s*,\s*"SPECIES_[^"]+"\s*,\s*"([^"]+)"\s*\]/g)) {
  if (Number(m[1]) < 1026) {
    vanillaSlugs.add(m[2]);
  }
}
if (vanillaSlugs.size < 1000) {
  throw new Error(`Expected >= 1000 vanilla slugs from er-sprite-manifest.ts, got ${vanillaSlugs.size}`);
}

const erDir = path.join(assetsDir, "images", "pokemon", "elite-redux");
const allEntries = fs
  .readdirSync(erDir, { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => d.name)
  .sort();

const slugs = [];
for (const slug of allEntries) {
  if (vanillaSlugs.has(slug)) {
    continue;
  }
  const iconPng = path.join(erDir, slug, "icon.png");
  const iconJson = path.join(erDir, slug, "icon.json");
  if (!fs.existsSync(iconPng) || !fs.existsSync(iconJson)) {
    continue;
  }
  slugs.push(slug);
}

console.log(
  `[pack-er-icons] Packing ${slugs.length} non-vanilla ER icons (skipped ${vanillaSlugs.size} vanilla base slugs)`,
);

const outDir = path.join(assetsDir, "images");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "er-pack-icons-"));

try {
  const sheetCount = Math.ceil(slugs.length / MAX_PER_SHEET);
  const summary = [];

  for (let sheetIndex = 0; sheetIndex < sheetCount; sheetIndex++) {
    const slice = slugs.slice(sheetIndex * MAX_PER_SHEET, (sheetIndex + 1) * MAX_PER_SHEET);
    const rows = Math.ceil(slice.length / COLS);
    const width = COLS * TILE_W;
    const height = rows * TILE_H;
    const sheetBase = `er_pokemon_icons_${sheetIndex}`;
    const pngOut = path.join(outDir, `${sheetBase}.png`);
    const jsonOut = path.join(outDir, `${sheetBase}.json`);

    // Crop top 32x32 frame of each icon into tmpDir (or use explicit frame rect from icon.json)
    const cropPaths = [];
    const frames = [];
    for (let idx = 0; idx < slice.length; idx++) {
      const slug = slice[idx];
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const srcPng = path.join(erDir, slug, "icon.png");
      const srcJson = JSON.parse(fs.readFileSync(path.join(erDir, slug, "icon.json"), "utf8"));
      const srcFrame = srcJson?.textures?.[0]?.frames?.[0]?.frame ?? { x: 0, y: 0, w: TILE_W, h: TILE_H };
      const tilePath = path.join(tmpDir, `${sheetIndex}_${String(idx).padStart(4, "0")}.png`);
      cropPaths.push({ srcPng, tilePath, crop: `${srcFrame.w}x${srcFrame.h}+${srcFrame.x}+${srcFrame.y}` });
      frames.push({
        filename: slug,
        rotated: false,
        trimmed: false,
        sourceSize: { w: TILE_W, h: TILE_H },
        spriteSourceSize: { x: 0, y: 0, w: TILE_W, h: TILE_H },
        frame: { x: col * TILE_W, y: row * TILE_H, w: TILE_W, h: TILE_H },
      });
    }

    // Pass cropped inputs directly as argv (60 KB << Linux ARG_MAX; avoids ImageMagick @file policy restriction)
    const lines = cropPaths.map(item => `${item.srcPng}[${item.crop}]`);

    execFileSync(
      "magick",
      [
        "montage",
        ...lines,
        "-background",
        "none",
        "-tile",
        `${COLS}x${rows}`,
        "-geometry",
        `${TILE_W}x${TILE_H}+0+0`,
        "-strip",
        `PNG32:${pngOut}`,
      ],
      { stdio: "inherit" },
    );

    const atlasJson = {
      textures: [
        {
          image: `${sheetBase}.png`,
          format: "RGBA8888",
          size: { w: width, h: height },
          scale: 1,
          frames,
        },
      ],
      meta: {
        app: "scripts/pack-er-icons.mjs",
        version: "1.0",
        smartupdate: `er-icons-${sheetIndex}-${slice.length}`,
      },
    };
    fs.writeFileSync(jsonOut, JSON.stringify(atlasJson), "utf8");

    const pngBytes = fs.statSync(pngOut).size;
    const jsonBytes = fs.statSync(jsonOut).size;
    summary.push({
      sheet: sheetBase,
      count: slice.length,
      dims: `${width}x${height}`,
      pngKB: Math.round(pngBytes / 1024),
      jsonKB: Math.round(jsonBytes / 1024),
    });
  }

  console.log("[pack-er-icons] Built sheets:", JSON.stringify(summary));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
