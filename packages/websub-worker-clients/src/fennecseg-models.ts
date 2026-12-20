/**
 * Slim FennecSeg model catalog for Evidence Creators (IRA / worklist / OHIF).
 * Source: SlicerWebSub-workers/fennecseg/models.json
 */

import {
  findMhubModelsForAnatomy,
  inferMhubBodyPartFromText,
  listMhubBodyPartsForModels,
  listMhubModelsForBodyPart,
  mhubContextHintsFromImagingStudy,
  normalizeMhubAnatomyTerms,
  type MhubModelDef,
} from './mhub-models.ts';

export type FennecsegModelDef = MhubModelDef;

/** @type {readonly FennecsegModelDef[]} */
/** Ids match ``SlicerWebSub-workers/fennecseg/models.json``. */
export const FENNECSEG_MODELS: readonly FennecsegModelDef[] = Object.freeze([
  {
    "name": "abdomen14",
    "label": "Abdomen (abdomen14)",
    "description": "spleen, kidneys, gallbladder, liver, stomach, pancreas, adrenal glands, esophagus, duodenum, aorta, inferior vena cava, portal and splenic veins",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "spleen",
      "kidney_right",
      "kidney_left",
      "gallbladder",
      "liver",
      "stomach",
      "pancreas",
      "adrenal_gland_right",
      "adrenal_gland_left",
      "esophagus",
      "duodenum",
      "aorta",
      "inferior_vena_cava",
      "portal_vein_and_splenic_vein"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "thorax7",
    "label": "Lungs and heart (thorax7)",
    "description": "five lung lobes, trachea, heart",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "lung_upper_lobe_left",
      "lung_lower_lobe_left",
      "lung_upper_lobe_right",
      "lung_middle_lobe_right",
      "lung_lower_lobe_right",
      "trachea",
      "heart"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "vessels14",
    "label": "Vessels (vessels14)",
    "description": "pulmonary vein, brachiocephalic trunk, subclavian and common carotid arteries, brachiocephalic veins, left atrial appendage, superior vena cava, iliac arteries and veins",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest",
      "Abdomen"
    ],
    "segments": [
      "pulmonary_vein",
      "brachiocephalic_trunk",
      "subclavian_artery_right",
      "subclavian_artery_left",
      "common_carotid_artery_right",
      "common_carotid_artery_left",
      "brachiocephalic_vein_left",
      "brachiocephalic_vein_right",
      "atrial_appendage_left",
      "superior_vena_cava",
      "iliac_artery_left",
      "iliac_artery_right",
      "iliac_vena_left",
      "iliac_vena_right"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "spine26",
    "label": "Spine (spine26)",
    "description": "vertebrae C1–L6 and sacrum",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Spine"
    ],
    "segments": [
      "vertebrae_C1",
      "vertebrae_C2",
      "vertebrae_C3",
      "vertebrae_C4",
      "vertebrae_C5",
      "vertebrae_C6",
      "vertebrae_C7",
      "vertebrae_T1",
      "vertebrae_T2",
      "vertebrae_T3",
      "vertebrae_T4",
      "vertebrae_T5",
      "vertebrae_T6",
      "vertebrae_T7",
      "vertebrae_T8",
      "vertebrae_T9",
      "vertebrae_T10",
      "vertebrae_T11",
      "vertebrae_T12",
      "vertebrae_L1",
      "vertebrae_L2",
      "vertebrae_L3",
      "vertebrae_L4",
      "vertebrae_L5",
      "vertebrae_L6",
      "sacrum"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "ribs26",
    "label": "Ribs (ribs26)",
    "description": "24 ribs, sternum, costal cartilages",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "rib_left_1",
      "rib_left_2",
      "rib_left_3",
      "rib_left_4",
      "rib_left_5",
      "rib_left_6",
      "rib_left_7",
      "rib_left_8",
      "rib_left_9",
      "rib_left_10",
      "rib_left_11",
      "rib_left_12",
      "rib_right_1",
      "rib_right_2",
      "rib_right_3",
      "rib_right_4",
      "rib_right_5",
      "rib_right_6",
      "rib_right_7",
      "rib_right_8",
      "rib_right_9",
      "rib_right_10",
      "rib_right_11",
      "rib_right_12",
      "sternum",
      "costal_cartilages"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "skeleton11",
    "label": "Large bones (skeleton11)",
    "description": "skull, humeri, scapulae, clavicles, femurs, hip bones",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "WHOLEBODY"
    ],
    "segments": [
      "skull",
      "humerus_left",
      "humerus_right",
      "scapula_left",
      "scapula_right",
      "clavicula_left",
      "clavicula_right",
      "femur_left",
      "femur_right",
      "hip_left",
      "hip_right"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "muscles10",
    "label": "Muscles (muscles10)",
    "description": "gluteus maximus, medius and minimus, deep back muscles, iliopsoas",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Pelvis"
    ],
    "segments": [
      "gluteus_maximus_left",
      "gluteus_maximus_right",
      "gluteus_medius_left",
      "gluteus_medius_right",
      "gluteus_minimus_left",
      "gluteus_minimus_right",
      "autochthon_left",
      "autochthon_right",
      "iliopsoas_left",
      "iliopsoas_right"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "organs9",
    "label": "Brain, spinal cord, gut and pelvis (organs9)",
    "description": "brain, spinal cord, thyroid, small bowel, colon, urinary bladder, prostate, kidney cysts",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "WHOLEBODY"
    ],
    "segments": [
      "brain",
      "spinal_cord",
      "thyroid_gland",
      "small_bowel",
      "colon",
      "urinary_bladder",
      "prostate",
      "kidney_cyst_left",
      "kidney_cyst_right"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  },
  {
    "name": "limbs28",
    "label": "Arms, hands, legs and feet (limbs28)",
    "description": "humeri, scapulae, femurs, radii, ulnae, carpals, metacarpals, fingers, patellae, tibiae, fibulae, tarsals, metatarsals, toes",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Extremity"
    ],
    "segments": [
      "humerus_left",
      "humerus_right",
      "scapula_left",
      "scapula_right",
      "femur_left",
      "femur_right",
      "radius_left",
      "radius_right",
      "ulna_left",
      "ulna_right",
      "carpal_left",
      "carpal_right",
      "metacarpal_left",
      "metacarpal_right",
      "fingers_left",
      "fingers_right",
      "patella_left",
      "patella_right",
      "tibia_left",
      "tibia_right",
      "fibula_left",
      "fibula_right",
      "tarsal_left",
      "tarsal_right",
      "metatarsal_left",
      "metatarsal_right",
      "toes_left",
      "toes_right"
    ],
    "githubUrl": "https://github.com/pycadd/FennecSeg",
    "websiteUrl": "https://pycadd.github.io/FennecSeg/",
    "cite": "Mokhtari, Mohammed El Amine; Mokhtari, Nour Islam (2026). FennecSeg: Compact CT Segmentation Models that Match TotalSegmentator at a Fraction of the Compute. arXiv:2611.38223",
    "citeUrl": "https://arxiv.org/abs/2611.38223"
  }
] as FennecsegModelDef[]);

function modalityTokens(entry: string): string[] {
  return String(entry || '')
    .split('|')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
    .map((t) => (t === 'MRI' ? 'MR' : t === 'PET' ? 'PT' : t === 'CTAC' ? 'CT' : t));
}

function modelMatchesModality(model: FennecsegModelDef, modality: string): boolean {
  const want = modality.trim().toUpperCase();
  if (!want) return true;
  const normalizedWant =
    want === 'MRI' ? 'MR' : want === 'PET' ? 'PT' : want === 'CTAC' ? 'CT' : want;
  return model.modalities.some((m) => modalityTokens(m).includes(normalizedWant));
}

/** Filter FennecSeg models by open-study modality. Null/empty → all models. */
export function listFennecsegModelsForModality(
  modality: string | null | undefined,
): FennecsegModelDef[] {
  const raw = String(modality || '').trim();
  if (!raw) return [...FENNECSEG_MODELS];
  return FENNECSEG_MODELS.filter((m) => modelMatchesModality(m, raw));
}

export function listFennecsegBodyPartsForModels(
  models: readonly FennecsegModelDef[],
): string[] {
  return listMhubBodyPartsForModels(models);
}

export function listFennecsegModelsForBodyPart(
  models: readonly FennecsegModelDef[],
  bodyPart: string | null | undefined,
): FennecsegModelDef[] {
  return listMhubModelsForBodyPart(models, bodyPart);
}

export function normalizeFennecsegAnatomyTerms(
  query: string | null | undefined,
): string[] {
  return normalizeMhubAnatomyTerms(query);
}

export function findFennecsegModelsForAnatomy(
  query: string | null | undefined,
  models: readonly FennecsegModelDef[] = FENNECSEG_MODELS,
): FennecsegModelDef[] {
  return findMhubModelsForAnatomy(query, models);
}

export function inferFennecsegBodyPartFromText(
  text: string | null | undefined,
): string {
  const inferred = inferMhubBodyPartFromText(text);
  if (inferred === 'Lung') return 'Chest';
  if (inferred === 'Kidney' || inferred === 'Liver') return 'Abdomen';
  if (inferred === 'Prostate') return 'Pelvis';
  return inferred;
}

export function fennecsegContextHintsFromImagingStudy(
  context: unknown[] | null | undefined,
): { modality: string; description: string; bodyPart: string } {
  const hints = mhubContextHintsFromImagingStudy(context);
  return {
    ...hints,
    bodyPart: inferFennecsegBodyPartFromText(hints.description) || hints.bodyPart,
  };
}
