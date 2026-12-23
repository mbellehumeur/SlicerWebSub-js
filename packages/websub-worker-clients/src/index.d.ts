import type {
  CastProductStatusProbe,
  HubInferenceServerDef,
  HubProductInstance,
} from '@slicer-hub/client';

export function codingModality(value: unknown): string;
export function normalizeStudyModality(raw: unknown): string;
export function isEvidenceCreatorImagingModality(modality: unknown): boolean;
export function imagingModalityFromDisplaySets(
  displaySets: Iterable<{ Modality?: unknown } | null | undefined> | null | undefined
): string;
export function isFlexrayEligibleModality(modality: unknown): boolean;
export function isDentalEligibleModality(modality: unknown): boolean;
export function isTangerineEligibleModality(modality: unknown): boolean;
export function isFennecsegEligibleModality(modality: unknown): boolean;
export function isNnunetEligibleModality(modality: unknown): boolean;
export function isVox2seglamEligibleModality(modality: unknown): boolean;
export function isTotalSegEligibleModality(modality: unknown): boolean;
export function isEucaimEligibleModality(modality: unknown): boolean;
export function isMhubEligibleModality(modality: unknown): boolean;
export function modalityFromImagingStudyContext(context: unknown): string;
export function modalityEligibilityForServer(
  serverId: string,
  modality: unknown
): { ok: boolean; reason: string };

export type EvidenceCreatorRow = {
  server: HubInferenceServerDef;
  probe: CastProductStatusProbe | null;
  probing: boolean;
  instances: HubProductInstance[];
  selectedSubscriberName: string | null;
};

export type EvidenceCreatorsState = {
  selectedId: string | null;
  rows: EvidenceCreatorRow[];
  probing: boolean;
  studyModality: string;
  wsConnected: boolean;
  hasOpenStudy: boolean;
};

export function getRememberedProductSubscriber(product: string): string;
export function rememberProductSubscriber(
  product: string,
  subscriberName: string
): void;
export function resolveSelectedProductSubscriber(
  instances: HubProductInstance[] | null | undefined,
  product?: string,
  currentSelection?: string | null
): string | null;
export function selectEvidenceCreatorInstance(
  state: EvidenceCreatorsState,
  serverId: string,
  subscriberName: string
): EvidenceCreatorsState;
export function formatProductInstanceLabel(inst: HubProductInstance): string;
export function pickDefaultProductInstance(
  instances: HubProductInstance[],
  rememberedSubscriberName?: string
): HubProductInstance | null;

export function createEvidenceCreatorsState(): EvidenceCreatorsState;
export function orderEvidenceCreatorProbeRows<
  T extends {
    server: HubInferenceServerDef;
    probe?: { online?: boolean } | null;
    probing?: boolean;
  },
>(
  rows: T[],
  studyModality?: string,
  catalog?: readonly HubInferenceServerDef[]
): T[];
export function orderedEvidenceCreatorRows(
  state: EvidenceCreatorsState
): EvidenceCreatorRow[];
export function selectedEvidenceCreatorRow(
  state: EvidenceCreatorsState
): EvidenceCreatorRow | null;
export function selectEvidenceCreator(
  state: EvidenceCreatorsState,
  serverId: string
): EvidenceCreatorsState;
export function setEvidenceCreatorsStudyModality(
  state: EvidenceCreatorsState,
  modality: unknown
): EvidenceCreatorsState;
export function setEvidenceCreatorsSession(
  state: EvidenceCreatorsState,
  wsConnected: boolean,
  hasOpenStudy: boolean
): EvidenceCreatorsState;
export function evidenceCreatorModalityGate(
  serverId: string,
  studyModality: string
): { ok: boolean; reason: string };
export function preferredEvidenceCreatorId(
  availableIds: readonly string[],
  studyModality?: string,
  selectedId?: string | null
): string | null;
export function evidenceCreatorRunEligibility(
  state: EvidenceCreatorsState,
  opts?: { filesReady?: boolean; extraReason?: string }
): { canRun: boolean; reason: string; modalityOk: boolean };
export function applyEvidenceCreatorProbes(
  state: EvidenceCreatorsState,
  probed: Array<{
    server: HubInferenceServerDef;
    probe: CastProductStatusProbe;
    instances?: HubProductInstance[];
  }>
): EvidenceCreatorsState;

export type EvidenceCreatorsSession = {
  connected: boolean;
  client: object | null;
  /** Used by the default `probeServers` (falls back to the client's session). */
  subscriberName?: string;
  subscriberProductName?: string;
  subscriberActor?: string;
  topic?: string;
};

export type EvidenceCreatorsVolumeFile = { url: string; fileName: string };

export type EvidenceCreatorsPublishJobArgs = {
  product: string;
  hubEvent: string;
  files: EvidenceCreatorsVolumeFile[];
  contextExtras: Record<string, unknown>;
  /** Required pin for remote workers (multi-instance safe). */
  targetSubscriberName: string;
};

export type EvidenceCreatorsFlexrayChoice = {
  value?: string;
  id?: string;
  label?: string;
  optionLabel?: string;
};

export type EvidenceCreatorsDialogOptions = {
  /** Host node; the dialog is appended inside it. */
  root: HTMLElement;
  getSession: () => EvidenceCreatorsSession;
  getImagingStudyContext?: () => unknown[] | null;
  /** Falls back to `modalityFromImagingStudyContext(context)`. */
  getStudyModality?: () => string;
  /** Default: `probeCastInferenceServers` from `@slicer-hub/client`. */
  probeServers?: (
    client: object,
    session?: EvidenceCreatorsSession
  ) => Promise<
    Array<{ server: HubInferenceServerDef; probe: CastProductStatusProbe }>
  >;
  /** Default: volume files from `extractImagingStudyFiles(context)`. */
  resolveVolumeFiles?: (
    context: unknown[] | null
  ) => Promise<EvidenceCreatorsVolumeFile[]> | EvidenceCreatorsVolumeFile[];
  /** Required for Run to be enabled. */
  publishJob?: (
    args: EvidenceCreatorsPublishJobArgs
  ) => Promise<{ ok: boolean; detail?: string }>;
  getFlexrayChoices?: () =>
    | Promise<EvidenceCreatorsFlexrayChoice[]>
    | EvidenceCreatorsFlexrayChoice[];
  onOpen?: () => void;
  onClose?: () => void;
  /** Default `hub-ec` (bundled styles target the default prefix). */
  classPrefix?: string;
};

export type EvidenceCreatorsDialogAnchor =
  | HTMLElement
  | { left: number; top: number };

export type EvidenceCreatorsDialog = {
  open: (anchor?: EvidenceCreatorsDialogAnchor | null) => void;
  close: () => void;
  /** Append a (timestamped) status line to the dialog log. */
  appendLog: (line: string) => void;
  isOpen: () => boolean;
  /** Re-read session / study context / modality and re-render (no probe). */
  refresh: () => void;
  destroy: () => void;
  el: HTMLElement;
};

export function createEvidenceCreatorsDialog(
  options: EvidenceCreatorsDialogOptions
): EvidenceCreatorsDialog;

/** Inject `<style id="hub-ec-dialog-styles">` once (idempotent). */
export function ensureEvidenceCreatorsDialogStyles(
  doc?: Document
): HTMLStyleElement | null;

export type MhubModelDef = {
  name: string;
  label: string;
  description: string;
  modalities: string[];
  category: string;
  bodyParts: string[];
  segments: string[];
  githubUrl?: string;
  websiteUrl?: string;
  cite?: string;
  citeUrl?: string;
};

export const MHUB_MODELS: readonly MhubModelDef[];
export function formatModelModalities(
  modalities: readonly string[] | null | undefined
): string;
export function listMhubModelsForModality(
  modality: string | null | undefined
): MhubModelDef[];
export function listMhubBodyPartsForModels(models: MhubModelDef[]): string[];
export function listMhubModelsForBodyPart(
  models: MhubModelDef[],
  bodyPart: string
): MhubModelDef[];
export function normalizeMhubAnatomyTerms(query: string): string[];
export function findMhubModelsForAnatomy(
  query: string,
  models?: MhubModelDef[]
): MhubModelDef[];
export function inferMhubBodyPartFromText(text: string): string;
export function mhubContextHintsFromImagingStudy(context: unknown): {
  modality: string;
  bodyPart: string;
};

export type EucaimModelDef = MhubModelDef;
export const EUCAIM_MODELS: readonly EucaimModelDef[];
export function listEucaimModelsForModality(
  modality: string | null | undefined
): EucaimModelDef[];
export function listEucaimBodyPartsForModels(
  models: EucaimModelDef[]
): string[];
export function listEucaimModelsForBodyPart(
  models: EucaimModelDef[],
  bodyPart: string
): EucaimModelDef[];
export function normalizeEucaimAnatomyTerms(query: string): string[];
export function findEucaimModelsForAnatomy(
  query: string,
  models?: EucaimModelDef[]
): EucaimModelDef[];
export function inferEucaimBodyPartFromText(text: string): string;
export function eucaimContextHintsFromImagingStudy(context: unknown): {
  modality: string;
  description: string;
  bodyPart: string;
};

export type FennecsegModelDef = MhubModelDef;
export const FENNECSEG_MODELS: readonly FennecsegModelDef[];
export function listFennecsegModelsForModality(
  modality: string | null | undefined
): FennecsegModelDef[];
export function listFennecsegBodyPartsForModels(
  models: FennecsegModelDef[]
): string[];
export function listFennecsegModelsForBodyPart(
  models: FennecsegModelDef[],
  bodyPart: string
): FennecsegModelDef[];
export function normalizeFennecsegAnatomyTerms(query: string): string[];
export function findFennecsegModelsForAnatomy(
  query: string,
  models?: FennecsegModelDef[]
): FennecsegModelDef[];
export function inferFennecsegBodyPartFromText(text: string): string;
export function fennecsegContextHintsFromImagingStudy(context: unknown): {
  modality: string;
  description: string;
  bodyPart: string;
};

export type NnunetModelDef = MhubModelDef;
export const NNUNET_MODELS: readonly NnunetModelDef[];
export function listNnunetModelsForModality(
  modality: string | null | undefined
): NnunetModelDef[];
export function listNnunetBodyPartsForModels(
  models: NnunetModelDef[]
): string[];
export function listNnunetModelsForBodyPart(
  models: NnunetModelDef[],
  bodyPart: string
): NnunetModelDef[];
export function normalizeNnunetAnatomyTerms(query: string): string[];
export function findNnunetModelsForAnatomy(
  query: string,
  models?: NnunetModelDef[]
): NnunetModelDef[];
export function inferNnunetBodyPartFromText(text: string): string;
export function nnunetContextHintsFromImagingStudy(context: unknown): {
  modality: string;
  description: string;
  bodyPart: string;
};

export type TotalSegmentatorQuality = 'normal' | 'fast' | 'faster';
export interface TotalSegmentatorTaskInfo {
  title: string;
  modalities?: ('CT' | 'MR')[];
  qualityModes?: TotalSegmentatorQuality[];
  description?: string;
  supportsMultiLabel?: boolean;
  requiresLicense?: boolean;
}
export const TOTAL_SEGMENTATOR_TASKS: Record<string, TotalSegmentatorTaskInfo>;
export function getSupportedQualityModesForTask(
  taskId: string
): TotalSegmentatorQuality[];
export interface TotalSegmentatorTaskSelectItem {
  value: string;
  title: string;
  description?: string;
}
export function taskSelectItems(): TotalSegmentatorTaskSelectItem[];

export interface TotalSegmentatorOptions {
  task: string;
  quality: TotalSegmentatorQuality;
  outputSegmentGroupId: string | null;
  useStandardSegmentNames: boolean;
  cpu: boolean;
  robustCrop: boolean;
  removeSmallBlobs: boolean;
  higherOrderResampling: boolean;
}
export const DEFAULT_TOTAL_SEGMENTATOR_OPTIONS: TotalSegmentatorOptions;
export function normalizeTotalSegmentatorOptions(
  partial?: Partial<TotalSegmentatorOptions>
): TotalSegmentatorOptions;

export type TotalSegModality = 'CT' | 'MR';
export type TotalSegTask = {
  id: string;
  modality: TotalSegModality;
  group: string;
  title: string;
  licenseRequired?: boolean;
  supportsFast?: boolean;
  classes: readonly string[];
};
export type TotalSegClassHit = { className: string; task: TotalSegTask };
export const TOTAL_SEG_GROUP_LABELS: Readonly<Record<string, string>>;
export function getTotalSegTask(id: string): TotalSegTask | undefined;
export function groupsForModality(modality: TotalSegModality): string[];
export function searchClasses(
  query: string,
  modality: TotalSegModality
): TotalSegClassHit[];
export function taskOptionLabel(task: TotalSegTask): string;
export function taskSupportsFast(taskId: string): boolean;
export function tasksInGroup(
  group: string,
  modality: TotalSegModality
): TotalSegTask[];
export function defaultTaskId(modality: TotalSegModality): string;
