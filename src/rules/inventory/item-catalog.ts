import type { InventoryItem } from '../../core/contracts/combat-and-items.js';
import { ARMOR_AND_SHIELD_TEMPLATES } from './catalog/armor-and-shield-templates.js';
import { WEAPON_AND_FOCUS_TEMPLATES } from './catalog/weapon-and-focus-templates.js';
import { WEARABLES_AND_CONSUMABLES_TEMPLATES } from './catalog/wearables-and-consumables-templates.js';

export const BASE_ITEM_TEMPLATES: Readonly<Record<string, Omit<InventoryItem, 'instanceId'>>> = {
  ...WEAPON_AND_FOCUS_TEMPLATES,
  ...ARMOR_AND_SHIELD_TEMPLATES,
  ...WEARABLES_AND_CONSUMABLES_TEMPLATES,
};

export function instantiateItemTemplate(
  templateKey: string,
  instanceId: string,
  quantityOverride?: number,
): InventoryItem {
  const tpl = BASE_ITEM_TEMPLATES[templateKey];
  if (tpl === undefined) {
    throw new RangeError(`Unknown item template "${String(templateKey)}".`);
  }
  const cleanId = instanceId.trim();
  if (cleanId.length === 0) {
    throw new RangeError('Item instanceId must be non-empty.');
  }
  const quantity = quantityOverride ?? tpl.quantity;
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError(`Item quantity must be an integer >= 1, got ${quantity}.`);
  }
  return {
    ...tpl,
    instanceId: cleanId,
    quantity,
  };
}
