// Shared JSON column shapes. These mirror the API contract types
// (lib/api-spec/openapi.yaml -> @workspace/api-zod generated types)
// so route handlers can pass them through without re-mapping.

export interface NamedValueJson {
  name: string;
  value: string;
  source?: string | null;
}

export interface ChecklistItemJson {
  item: string;
  done: boolean;
  required?: boolean;
}

export interface WaterfallStepJson {
  label: string;
  value: number;
  kind: "TOTAL" | "COMPONENT" | "VARIANCE";
}

export interface ConsumptionPointJson {
  period: string;
  billedKwh: number;
  meteredKwh?: number | null;
  estimatedKwh?: number | null;
}

export interface SourceHierarchyLevelJson {
  level: number;
  source: string;
  quality: string;
  used: boolean;
}

export interface UploadErrorJson {
  code: string;
  message: string;
  row?: number | null;
  severity: string;
}

export interface LineageStepJson {
  step: string;
  status: string;
  at: string;
  detail?: string | null;
}

export interface BoundingBoxJson {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ApprovalRecordJson {
  id: string;
  role: string;
  decision: "PENDING" | "APPROVED" | "REJECTED";
  approver?: string | null;
  reason?: string | null;
  decidedAt?: string | null;
  conflictNote?: string | null;
}

export interface DisputePackSectionJson {
  id: string;
  title: string;
  kind: string;
  content: string;
  evidenceIds?: string[];
}

export interface CalculationRowJson {
  label: string;
  expected: number;
  actual: number;
  variance: number;
}

export interface ContractualBasisJson {
  clause: string;
  description: string;
}

export interface PackVersionJson {
  version: number;
  changedBy: string;
  changedAt: string;
  note?: string | null;
}

export interface RuleParameterJson {
  name: string;
  label: string;
  value: number;
  unit?: string | null;
}

export interface RuleLastRunJson {
  at: string;
  evaluated: number;
  flagged: number;
  passRatePct: number;
}

export interface RuleMonitoringJson {
  flagRatePct: number;
  falsePositiveRatePct?: number | null;
  avgResolutionDays?: number | null;
  trend: { period: string; flagged: number; resolved: number }[];
}

export interface TraceLinkJson {
  objectType: "SCREEN" | "API" | "TABLE" | "RULE" | "TEST" | "RELEASE" | "KPI";
  objectId: string;
  label?: string | null;
  status?: string | null;
  evidence?: string | null;
}

export interface MappingColumnJson {
  sourceColumn: string;
  samples: string[];
  mappedTo?: string | null;
  required: boolean;
  transform?: string | null;
}

export interface MappingTargetFieldJson {
  field: string;
  label: string;
  required: boolean;
  mapped: boolean;
}

export interface MappingTemplateColumnJson {
  sourceColumn: string;
  targetField: string;
  transform?: string | null;
  sample?: string | null;
}

export interface MappingSuggestionJson {
  targetKey: string;
  targetLabel: string;
  confidence: number;
}

export interface RuleExplanationJson {
  ruleVersion: number;
  formula: string;
  inputs: NamedValueJson[];
  intermediateValues: NamedValueJson[];
  expected?: number | null;
  actual?: number | null;
  variance?: number | null;
  variancePct?: number | null;
  tolerance?: string | null;
}

export interface SiteAnomalyJson {
  period: string;
  note: string;
  severity: string;
}

export interface SupplierContactJson {
  name: string;
  role: string;
  email: string;
}

export interface ExtractionDiscrepancyJson {
  field: string;
  extracted?: string | null;
  expected?: string | null;
  note: string;
}

export interface MappingPreviewRowJson {
  cells: Record<string, string>;
}
