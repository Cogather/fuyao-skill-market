import { validateWorkflowCapabilityName } from './workflowCapabilityName';

export function validateProductCatalogItemName(value: string, _productName: string): string {
  return validateWorkflowCapabilityName(value, '');
}

export const validateScenarioCreationCode = validateProductCatalogItemName;
