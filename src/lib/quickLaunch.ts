/**
 * First-launch workspace seeding.
 *
 * Currently empty in the open-source build. The hook is preserved so
 * downstream distros (or future onboarding flows) can pre-pin a few
 * starter entries — e.g., a docs link, a sample repo — without having
 * to touch App.tsx. Gated by settings.hasSeededDefaults so it runs
 * exactly once per install.
 */

import * as workspaces from "./workspaces";
import { settings } from "./store";

interface SeedEntry {
  path: string;
  name: string;
  profileId: string;
}

// Add SeedEntry rows here to pre-pin workspaces for new users.
const SEED: SeedEntry[] = [];

export function seedDefaults(): void {
  if (settings.get("hasSeededDefaults")) return;
  for (const e of SEED) {
    workspaces.pin(e.path);
    workspaces.rename(e.path, e.name);
    workspaces.setDefaultProfile(e.path, e.profileId);
  }
  settings.set("hasSeededDefaults", true);
}
