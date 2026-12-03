import type { CombatPosition } from '../../../core/contracts/abilities-and-skills.js';
import type { ActorState } from '../../../core/contracts/actor-state.js';
import type {
  PaladinFlameStance,
  ShamanTotemId,
  TamedBeastFamily,
} from '../../../core/contracts/ancestries-and-classes.js';
import type { CommandRegistry } from '../../../core/engine/command-bus.js';
import { CommandRejectedError, type GameCommand } from '../../../core/engine/engine-types.js';
import type { RngCursor } from '../../../core/rng/seeded-rng.js';
import { computeActorSheet } from '../../actor/actor-sheet.js';
import { BARD_TECHNIQUES, executeBardTechnique } from './bard/bard-techniques.js';
import type {
  BardBladeFlourishKind,
  ExecuteHybridTechniqueInput,
  ExecuteHybridTechniqueResult,
  HybridTechniqueDefinition,
  HybridTechniqueId,
  ShamanImbuableElement,
} from './hybrid-technique-types.js';
import { setPaladinFlameStance } from './paladin/paladin-mechanics.js';
import { PALADIN_TECHNIQUES, executePaladinTechnique } from './paladin/paladin-techniques.js';
import {
  releaseRangerBeastCompanion,
  stableRangerBeastInGuildResidence,
} from './ranger/ranger-beast-companion.js';
import { RANGER_TECHNIQUES, executeRangerTechnique } from './ranger/ranger-techniques.js';
import { SHAMAN_TECHNIQUES, executeShamanTechnique } from './shaman/shaman-techniques.js';

export type {
  BardBladeFlourishKind,
  ExecuteHybridTechniqueInput,
  ExecuteHybridTechniqueResult,
  HybridTechniqueDefinition,
  HybridTechniqueId,
  ShamanImbuableElement,
};

export const HYBRID_TECHNIQUE_CATALOG: Readonly<
  Record<HybridTechniqueId, HybridTechniqueDefinition>
> = {
  ...PALADIN_TECHNIQUES,
  ...RANGER_TECHNIQUES,
  ...SHAMAN_TECHNIQUES,
  ...BARD_TECHNIQUES,
};

export function executeHybridTechnique(
  rng: RngCursor,
  actor: ActorState,
  input: ExecuteHybridTechniqueInput,
): ExecuteHybridTechniqueResult {
  if (actor.vitality.lifeState === 'DEAD') {
    throw new CommandRejectedError('ACTOR_DEAD', `error.actor.dead:${actor.id}`);
  }
  const def = HYBRID_TECHNIQUE_CATALOG[input.techniqueId];
  if (def.classId !== actor.classId) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.technique.wrong_class:${input.techniqueId}`,
    );
  }
  if (actor.level < def.minLevel) {
    throw new CommandRejectedError(
      'INVALID_COMMAND_PAYLOAD',
      `error.technique.level_locked:${def.minLevel}`,
    );
  }

  const sheet = computeActorSheet(actor);
  const baseEmpty: ExecuteHybridTechniqueResult = {
    actor,
    targetActor: input.targetActor ?? null,
    checkResults: [],
    damageDealt: 0,
    secondarySplashDamage: 0,
    damageType: null,
    healingDone: 0,
    damageReduced: 0,
    inspirationDieGranted: 0,
  };

  switch (def.classId) {
    case 'PALADIN':
      return executePaladinTechnique(rng, actor, sheet, input, baseEmpty);
    case 'RANGER':
      return executeRangerTechnique(rng, actor, sheet, input, baseEmpty);
    case 'SHAMAN':
      return executeShamanTechnique(rng, actor, sheet, input, baseEmpty);
    case 'BARD':
      return executeBardTechnique(rng, actor, sheet, input, baseEmpty);
    default:
      return baseEmpty;
  }
}

export type ExecuteHybridTechniqueCommand = GameCommand<
  'EXECUTE_HYBRID_TECHNIQUE',
  {
    readonly actorId: string;
    readonly targetActorId?: string;
    readonly secondaryTargetActorIds?: readonly string[];
    readonly techniqueId: HybridTechniqueId;
    readonly smiteRank?: 1 | 2 | 3;
    readonly polarity?: 'RADIANT' | 'NECROTIC';
    readonly flameStance?: PaladinFlameStance;
    readonly injectManaForPurge?: boolean;
    readonly imbuedElement?: ShamanImbuableElement;
    readonly offHandImbuedElement?: ShamanImbuableElement;
    readonly totemId?: ShamanTotemId;
    readonly beastSpeciesId?: string;
    readonly beastName?: string;
    readonly beastFamily?: TamedBeastFamily;
    readonly flourishKind?: BardBladeFlourishKind;
    readonly useFreeMasterFlourish?: boolean;
    readonly repositionToBand?: CombatPosition;
  }
>;

export type SetPaladinFlameStanceCommand = GameCommand<
  'SET_PALADIN_FLAME_STANCE',
  {
    readonly actorId: string;
    readonly stance: PaladinFlameStance;
  }
>;

export type ManageRangerBeastCompanionCommand = GameCommand<
  'MANAGE_RANGER_BEAST_COMPANION',
  {
    readonly actorId: string;
    readonly mode: 'RELEASE' | 'STABLE';
    readonly hasGuildResidence?: boolean;
    readonly retrieveBeastId?: string;
  }
>;

export function registerHybridTechniqueCommands(registry: CommandRegistry): CommandRegistry {
  registry.register<ExecuteHybridTechniqueCommand>('EXECUTE_HYBRID_TECHNIQUE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    const targetActor =
      cmd.payload.targetActorId !== undefined ? ctx.getActor(cmd.payload.targetActorId) : undefined;
    const secondaryTargets =
      cmd.payload.secondaryTargetActorIds !== undefined
        ? cmd.payload.secondaryTargetActorIds.map((id) => ctx.getActor(id))
        : undefined;

    const res = executeHybridTechnique(ctx.getRng('combat'), actor, {
      techniqueId: cmd.payload.techniqueId,
      ...(targetActor !== undefined ? { targetActor } : {}),
      ...(secondaryTargets !== undefined ? { secondaryTargets } : {}),
      ...(cmd.payload.smiteRank !== undefined ? { smiteRank: cmd.payload.smiteRank } : {}),
      ...(cmd.payload.polarity !== undefined ? { polarity: cmd.payload.polarity } : {}),
      ...(cmd.payload.flameStance !== undefined ? { flameStance: cmd.payload.flameStance } : {}),
      ...(cmd.payload.injectManaForPurge !== undefined
        ? { injectManaForPurge: cmd.payload.injectManaForPurge }
        : {}),
      ...(cmd.payload.imbuedElement !== undefined
        ? { imbuedElement: cmd.payload.imbuedElement }
        : {}),
      ...(cmd.payload.offHandImbuedElement !== undefined
        ? { offHandImbuedElement: cmd.payload.offHandImbuedElement }
        : {}),
      ...(cmd.payload.totemId !== undefined ? { totemId: cmd.payload.totemId } : {}),
      ...(cmd.payload.beastSpeciesId !== undefined
        ? { beastSpeciesId: cmd.payload.beastSpeciesId }
        : {}),
      ...(cmd.payload.beastName !== undefined ? { beastName: cmd.payload.beastName } : {}),
      ...(cmd.payload.beastFamily !== undefined ? { beastFamily: cmd.payload.beastFamily } : {}),
      ...(cmd.payload.flourishKind !== undefined ? { flourishKind: cmd.payload.flourishKind } : {}),
      ...(cmd.payload.useFreeMasterFlourish !== undefined
        ? { useFreeMasterFlourish: cmd.payload.useFreeMasterFlourish }
        : {}),
      ...(cmd.payload.repositionToBand !== undefined
        ? { repositionToBand: cmd.payload.repositionToBand }
        : {}),
    });
    ctx.setActor(res.actor);
    if (res.targetActor !== null) {
      ctx.setActor(res.targetActor);
    }
    for (const check of res.checkResults) {
      ctx.emitEvent({
        type: 'DICE_CHECK_ROLLED',
        checkKey: `hybrid.${cmd.payload.techniqueId.toLowerCase()}`,
        category: check.category,
        result: check,
      });
    }
  });

  registry.register<SetPaladinFlameStanceCommand>('SET_PALADIN_FLAME_STANCE', (ctx, cmd) => {
    const actor = ctx.getActor(cmd.payload.actorId);
    ctx.setActor(setPaladinFlameStance(actor, cmd.payload.stance));
  });

  registry.register<ManageRangerBeastCompanionCommand>(
    'MANAGE_RANGER_BEAST_COMPANION',
    (ctx, cmd) => {
      const actor = ctx.getActor(cmd.payload.actorId);
      if (cmd.payload.mode === 'RELEASE') {
        ctx.setActor(releaseRangerBeastCompanion(actor));
      } else {
        ctx.setActor(
          stableRangerBeastInGuildResidence(actor, {
            hasGuildResidence: cmd.payload.hasGuildResidence === true,
            ...(cmd.payload.retrieveBeastId !== undefined
              ? { retrieveBeastId: cmd.payload.retrieveBeastId }
              : {}),
          }),
        );
      }
    },
  );

  return registry;
}
