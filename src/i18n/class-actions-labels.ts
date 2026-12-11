import type { SupportedLocale } from '../core/core-boundary.js';
import type { ClassWorldActionRequirementFailure } from '../rules/classes/world-actions/class-world-action-types.js';
import { BASE_ITEM_TEMPLATES } from '../rules/inventory/item-catalog.js';
import { getClassResourceLabel } from './character-labels.js';
import esClassActions from './es/class-actions.json' with { type: 'json' };
import type { TemplateParams } from './grammar-types.js';
import { getItemTemplateName } from './items-and-spells-labels.js';
import { renderTemplate } from './template-engine.js';

const FALLBACK_LOCALE: SupportedLocale = 'es';

function getDict(_locale: SupportedLocale = FALLBACK_LOCALE) {
  return esClassActions;
}

export function getStarterPackageLabel(labelKey: string, locale: SupportedLocale = 'es'): string {
  const dict = getDict(locale).starterPackages as Readonly<Record<string, string>>;
  return dict[labelKey] ?? labelKey;
}

export function getClassWorldActionName(nameKey: string, locale: SupportedLocale = 'es'): string {
  const dict = getDict(locale).actions as Readonly<Record<string, string>>;
  return dict[nameKey] ?? nameKey;
}

export function getClassWorldActionDescription(
  descKey: string,
  locale: SupportedLocale = 'es',
): string {
  const dict = getDict(locale).actions as Readonly<Record<string, string>>;
  return dict[descKey] ?? descKey;
}

export function getClassWorldActionOutcomeText(
  outcomeKey: string,
  params: TemplateParams = {},
  locale: SupportedLocale = 'es',
): string {
  const dict = getDict(locale).outcomes as Readonly<Record<string, string>>;
  const template = dict[outcomeKey] ?? dict['class_action.outcome.generic.failure'] ?? outcomeKey;
  return renderTemplate(template, params);
}

export function formatRequirementFailures(
  failures: readonly ClassWorldActionRequirementFailure[],
  locale: SupportedLocale = 'es',
): string {
  const reqDict = getDict(locale).requirements as Readonly<Record<string, string>>;
  return failures
    .map((failure) => {
      const tpl = reqDict[failure.code] ?? failure.code;
      const params: Record<string, string | number> = {};
      if (failure.param !== undefined) {
        params.param = failure.param;
      }
      if (failure.requiredQty !== undefined) {
        params.qty = failure.requiredQty;
      }
      if (
        (failure.code === 'MISSING_ITEM' || failure.code === 'MISSING_CONSUMABLE') &&
        typeof failure.param === 'string'
      ) {
        const itemTpl = BASE_ITEM_TEMPLATES[failure.param];
        params.item =
          itemTpl !== undefined ? getItemTemplateName(itemTpl.nameKey, locale) : failure.param;
      }
      if (
        (failure.code === 'INSUFFICIENT_PRIMARY_RESOURCE' ||
          failure.code === 'INSUFFICIENT_SECONDARY_RESOURCE') &&
        typeof failure.param === 'string'
      ) {
        params.resource = getClassResourceLabel(
          failure.param as Parameters<typeof getClassResourceLabel>[0],
          locale,
        );
      }
      return renderTemplate(tpl, params);
    })
    .join(' + ');
}
