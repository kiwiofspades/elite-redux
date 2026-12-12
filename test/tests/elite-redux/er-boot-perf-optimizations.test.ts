/*
 * SPDX-FileCopyrightText: 2024-2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import {
  arePackedErIconAtlasesLoaded,
  ER_PACKED_ICON_ATLAS_KEYS,
  hasErIconTexture,
  resolveErIconAtlasKey,
  resolveErIconFrame,
} from "#data/elite-redux/er-icon-atlas";
import { ER_SPRITE_MANIFEST } from "#data/elite-redux/er-sprite-manifest";
import { describe, expect, it, vi } from "vitest";

describe("ER initial-load performance optimizations", () => {
  it("resolves direct R2 asset URLs when base is configured and leaves local files relative", async () => {
    const { resolveDirectAssetUrl } = await vi.importActual<typeof import("#utils/fetch-utils")>("#utils/fetch-utils");
    const base = "https://pub-c1ea56ba3f104a4c9e57aa4095394be4.r2.dev";
    const sha = "7434736330000000000000000000000000000000";

    expect(resolveDirectAssetUrl("images/er_pokemon_icons_0.png", base, sha)).toBe(
      `${base}/images/er_pokemon_icons_0.png?v=${sha}`,
    );
    expect(resolveDirectAssetUrl("./fonts/pokemon-bw.ttf", base, sha)).toBe(`${base}/fonts/pokemon-bw.ttf?v=${sha}`);
    expect(resolveDirectAssetUrl("starter-colors.json", base, sha)).toBe(`${base}/starter-colors.json?v=${sha}`);
    // Already-absolute URLs and local Pages files stay untouched
    expect(resolveDirectAssetUrl(`${base}/images/items.png?v=${sha}`, base, sha)).toBe(
      `${base}/images/items.png?v=${sha}`,
    );
    expect(resolveDirectAssetUrl("./locales/en/menu.json", base, sha)).toBe("./locales/en/menu.json");
    expect(resolveDirectAssetUrl("manifest.json", base, sha)).toBe("manifest.json");
    // Unset base (dev/prod/test) is a strict no-op
    expect(resolveDirectAssetUrl("images/items.png", "", sha)).toBe("images/items.png");
  });

  it("compacted ER_SPRITE_MANIFEST preserves all 1906 entries and exact 11 path fields", () => {
    expect(ER_SPRITE_MANIFEST.length).toBe(1906);
    const bulba = ER_SPRITE_MANIFEST[0];
    expect(bulba).toEqual({
      speciesId: 1,
      speciesConst: "SPECIES_BULBASAUR",
      slug: "bulbasaur",
      paths: {
        front: "assets/images/pokemon/elite-redux/bulbasaur/front.png",
        back: "assets/images/pokemon/elite-redux/bulbasaur/back.png",
        icon: "assets/images/pokemon/elite-redux/bulbasaur/icon.png",
        animFront: "assets/images/pokemon/elite-redux/bulbasaur/anim_front.png",
        footprint: "assets/images/pokemon/elite-redux/bulbasaur/footprint.png",
        shinyFront: "assets/images/pokemon/elite-redux/bulbasaur/shiny.png",
        shinyBack: "assets/images/pokemon/elite-redux/bulbasaur/shiny-back.png",
        shinyPlusFront: "assets/images/pokemon/elite-redux/bulbasaur/shiny-2.png",
        shinyPlusBack: "assets/images/pokemon/elite-redux/bulbasaur/shiny-back-2.png",
        shinyUltraFront: "assets/images/pokemon/elite-redux/bulbasaur/shiny-3.png",
        shinyUltraBack: "assets/images/pokemon/elite-redux/bulbasaur/shiny-back-3.png",
      },
    });
  });

  it("packed ER icon atlas falls back transparently to per-slug er_icon__ when sheets are unloaded", () => {
    expect(ER_PACKED_ICON_ATLAS_KEYS).toEqual(["er_pokemon_icons_0", "er_pokemon_icons_1"]);
    expect(arePackedErIconAtlasesLoaded(undefined)).toBe(false);
    expect(resolveErIconAtlasKey("rattata_redux")).toBe("er_icon__rattata_redux");
    expect(resolveErIconFrame("rattata_redux")).toBe("0001.png");
    expect(hasErIconTexture("rattata_redux")).toBe(false);
  });
});
