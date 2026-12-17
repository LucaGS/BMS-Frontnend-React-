/** IDs der geführten Einzel-Anleitungen. Eigene Datei ohne Abhängigkeiten, damit der Store sie ohne Zirkelbezug kennt. */
export const WORKFLOW_IDS = ['green-area', 'tree', 'inspection', 'photo', 'report', 'due'] as const;

export type WorkflowId = (typeof WORKFLOW_IDS)[number];

export const isWorkflowId = (value: unknown): value is WorkflowId =>
  typeof value === 'string' && (WORKFLOW_IDS as readonly string[]).includes(value);
