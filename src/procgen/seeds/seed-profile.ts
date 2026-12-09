import {
  RngCursor,
  createRngState,
  forkRngState,
  normalizeSeed,
} from '../../core/rng/seeded-rng.js';
import type { BiomeId } from '../world/biome-types.js';
import { isLocationAllowedInBiome } from '../world/location-registry.js';
import type { LocationKindId } from '../world/location-types.js';
import {
  SITUATION_ARCHETYPE_CATALOG,
  SITUATION_ARCHETYPE_IDS,
  type SituationArchetypeId,
} from './situation-archetypes.js';

export interface RegionalSituationSeed {
  readonly regionIndex: number;
  readonly regionSubSeed: string;
  readonly dominantSituation: SituationArchetypeId;
  readonly secondarySituation: SituationArchetypeId;
  readonly anchorBiome: BiomeId;
  readonly anchorLocationKind: LocationKindId;
}

/**
 * Multi-focus world seed profile.
 * A master seed + regional sub-seeds define the starting point and initial regional tensions,
 * while guaranteeing that multiple distinct themes/situations coexist simultaneously in the world.
 */
export interface WorldSeedProfile {
  readonly masterSeed: string;
  readonly startingSituation: SituationArchetypeId;
  readonly startingBiome: BiomeId;
  readonly startingLocationKind: LocationKindId;
  readonly concurrentWorldSituations: readonly SituationArchetypeId[];
  readonly regionalSeeds: readonly RegionalSituationSeed[];
  readonly startingWeightMultipliersByTag: Readonly<Record<string, number>>;
}

export interface DeriveSeedProfileOptions {
  readonly forcedStartingSituation?: SituationArchetypeId;
  readonly regionCount?: number;
}

function pickCompatibleLocationForBiome(
  cursor: RngCursor,
  candidates: readonly LocationKindId[],
  biome: BiomeId,
): LocationKindId {
  const compatible = candidates.filter((loc) => isLocationAllowedInBiome(loc, biome));
  if (compatible.length > 0) {
    return cursor.pickOne(compatible);
  }
  return candidates[0] ?? 'TOWN';
}

export function deriveWorldSeedProfile(
  rawMasterSeed: string,
  options?: DeriveSeedProfileOptions,
): WorldSeedProfile {
  const masterSeed = normalizeSeed(rawMasterSeed);
  const regionCount = Math.max(3, Math.min(8, options?.regionCount ?? 5));
  const worldCursor = new RngCursor(createRngState(masterSeed, 'world/profile'));

  const startingSituation =
    options?.forcedStartingSituation ?? worldCursor.pickOne(SITUATION_ARCHETYPE_IDS);
  const startDef = SITUATION_ARCHETYPE_CATALOG[startingSituation];
  const startingBiome = worldCursor.pickOne(startDef.preferredStartBiomes);
  const startingLocationKind = pickCompatibleLocationForBiome(
    worldCursor,
    startDef.preferredStartLocations,
    startingBiome,
  );

  // Pick distinct concurrent world situations so the world is never locked to a single genre.
  const remainingPool = SITUATION_ARCHETYPE_IDS.filter((id) => id !== startingSituation);
  const shuffledPool = worldCursor.shuffle(remainingPool);
  const concurrentWorldSituations: SituationArchetypeId[] = [
    startingSituation,
    ...shuffledPool.slice(0, regionCount - 1),
  ];

  const regionalSeeds: RegionalSituationSeed[] = [];
  for (let i = 0; i < regionCount; i += 1) {
    const regionSubSeed = `${masterSeed}::region-${i + 1}`;
    const regionCursor = new RngCursor(
      forkRngState(masterSeed, 'world/regions', `region-${i + 1}`),
    );
    const dominantSituation = concurrentWorldSituations[i] ?? startingSituation;
    const secondaryPool = SITUATION_ARCHETYPE_IDS.filter((id) => id !== dominantSituation);
    const secondarySituation = regionCursor.pickOne(secondaryPool);
    const domDef = SITUATION_ARCHETYPE_CATALOG[dominantSituation];

    const anchorBiome = i === 0 ? startingBiome : regionCursor.pickOne(domDef.preferredStartBiomes);
    const anchorLocationKind =
      i === 0
        ? startingLocationKind
        : pickCompatibleLocationForBiome(regionCursor, domDef.preferredStartLocations, anchorBiome);

    regionalSeeds.push({
      regionIndex: i,
      regionSubSeed,
      dominantSituation,
      secondarySituation,
      anchorBiome,
      anchorLocationKind,
    });
  }

  return {
    masterSeed,
    startingSituation,
    startingBiome,
    startingLocationKind,
    concurrentWorldSituations,
    regionalSeeds,
    startingWeightMultipliersByTag: startDef.weightMultipliersByTag,
  };
}
