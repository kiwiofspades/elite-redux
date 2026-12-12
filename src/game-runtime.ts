/*
 * SPDX-FileCopyrightText: 2024-2026 Pagefault Games
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// biome-ignore assist/source/organizeImports: #app/init/init must evaluate before #app/battle-scene (Rolldown strictExecutionOrder base-class init order)
import { initializeGameYielding } from "#app/init/init";

import { BattleScene } from "#app/battle-scene";

export { BattleScene, initializeGameYielding };
