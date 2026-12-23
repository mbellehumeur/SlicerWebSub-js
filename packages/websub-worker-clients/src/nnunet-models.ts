/**
 * Slim nnU-Net model catalog for Evidence Creators (IRA / worklist / OHIF).
 * Source: SlicerWebSub-workers/nnunet/models.json (v1 single-channel ids only).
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

export type NnunetModelDef = MhubModelDef;

/** Ids match ``SlicerWebSub-workers/nnunet/models.json`` ``models[].id``. */
export const NNUNET_MODELS: readonly NnunetModelDef[] = Object.freeze([
  {
    "name": "acdc",
    "label": "acdc",
    "description": "Short-axis cine MRI of the ACDC challenge (MICCAI 2017, University Hospital of Dijon) with segmentation of the right ventricle cavity, the left ventricle myocardium and the left ventricle cavity.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "right ventricle cavity",
      "left ventricle myocardium",
      "left ventricle cavity"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_acdc",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "adrenal-acc-ki67",
    "label": "adrenal acc ki67",
    "description": "Contrast-enhanced abdominal CT of patients with pathologically proven adrenocortical carcinoma (MD Anderson Cancer Center) from the TCIA Adrenal-ACC-Ki67-Seg collection, with segmentation of the adrenal tumor (one lesion per scan).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "adrenocortical carcinoma"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_adrenal-acc-ki67",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "aeropath",
    "label": "aeropath",
    "description": "Chest CT of 27 patients with airway-affecting pathologies (emphysema to large tumors) from the AeroPath benchmark, with labels for the lungs and the airway tree (trachea and bronchi).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "lungs",
      "airways (trachea and bronchi)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_aeropath",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "aiib2023",
    "label": "aiib2023",
    "description": "Chest HRCT of patients with fibrotic lung disease (OSIC repository) with airway labels, the 120-case training set of the AIIB23 challenge (MICCAI 2023, Task 1 airway segmentation).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "airway"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_aiib2023",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "amos2022",
    "label": "amos2022",
    "description": "Abdominal CT and MRI (mixed in one channel) with segmentations of 15 abdominal organs from AMOS 2022 (Multi-Modality Abdominal Multi-Organ Segmentation Challenge, MICCAI 2022; Longgang District Central and People's Hospitals, Shenzhen), post-challenge Zenodo release.",
    "modalities": [
      "CT",
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "spleen",
      "right kidney",
      "left kidney",
      "gall bladder",
      "esophagus",
      "liver",
      "stomach",
      "aorta",
      "inferior vena cava",
      "pancreas",
      "right adrenal gland",
      "left adrenal gland",
      "duodenum",
      "bladder",
      "prostate/uterus"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_amos2022",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "aortaseg2024",
    "label": "aortaseg2024",
    "description": "CT angiography (1 mm isotropic) of the aorta from the training set of the MICCAI 2024 AortaSeg24 challenge (50 cases), with 23 labels for the SVS/STS aortic zones 0-11 and the aortic branches (innominate, left common carotid, left subclavian, celiac, SMA, renal and iliac arteries).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "aortic zone 0",
      "innominate artery (brachiocephalic trunk)",
      "aortic zone 1",
      "left common carotid artery",
      "aortic zone 2",
      "left subclavian artery",
      "aortic zone 3",
      "aortic zone 4",
      "aortic zone 5",
      "aortic zone 6",
      "celiac artery (celiac trunk)",
      "aortic zone 7",
      "superior mesenteric artery",
      "aortic zone 8",
      "right renal artery",
      "left renal artery",
      "aortic zone 9",
      "aortic zone 10 right (right common iliac artery)",
      "aortic zone 10 left (left common iliac artery)",
      "right internal iliac artery",
      "left internal iliac artery",
      "aortic zone 11 right (right external iliac artery)",
      "aortic zone 11 left (left external iliac artery)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_aortaseg2024",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "atlas2022-stroke",
    "label": "atlas2022 stroke",
    "description": "T1-weighted brain MRI of stroke patients with manually segmented stroke lesions from ATLAS v2.0 (Anatomical Tracings of Lesions After Stroke), the 655 public training cases, defaced and registered to MNI152NLin2009aSym space (1 mm).",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "stroke lesion"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_atlas2022-stroke",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "atlas2023-liver",
    "label": "atlas2023 liver",
    "description": "Contrast-enhanced T1-weighted liver MRI (VIBE/LAVA, fat-saturated) of patients with unresectable hepatocellular carcinoma, mostly from the University Hospital Dijon, with manual liver and tumor segmentations from the ATLAS (A Tumor and Liver Automatic Segmentation) challenge at MICCAI 2023.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "liver tumour"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_atlas2023-liver",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "atm2022",
    "label": "atm2022",
    "description": "Chest CT with airway tree labels from the ATM'22 challenge (MICCAI 2022) training set; CTs come from Shanghai Chest Hospital and LIDC-IDRI.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "airway tree"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_atm2022",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "atriaseg2018",
    "label": "atriaseg2018",
    "description": "3D late gadolinium-enhanced (LGE) MRI of patients with atrial fibrillation from the 2018 Atrial Segmentation Challenge (STACOM 2018, mainly University of Utah), with segmentation of the left atrium cavity and left atrium wall.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "left atrium cavity",
      "left atrium wall"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_atriaseg2018",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "brats2024-men-rt",
    "label": "brats2024 men rt",
    "description": "Pre-radiotherapy planning 3D post-contrast T1-weighted brain MRI of meningioma patients from the BraTS 2024 Meningioma Radiotherapy challenge (BraTS-MEN-RT), in native acquisition space, defaced but not skull-stripped, with the gross tumor volume (GTV) as single target.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "gross tumor volume (GTV) of the meningioma"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_brats2024-men-rt",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "btcv",
    "label": "btcv",
    "description": "Contrast-enhanced (portal venous) abdominal CT with manual segmentations of 13 abdominal organs, from the Abdomen part of the MICCAI 2015 'Multi-Atlas Labeling Beyond the Cranial Vault' challenge (BTCV, Vanderbilt University Medical Center).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "spleen",
      "right kidney",
      "left kidney",
      "gallbladder",
      "esophagus",
      "liver",
      "stomach",
      "aorta",
      "inferior vena cava",
      "portal vein and splenic vein",
      "pancreas",
      "right adrenal gland",
      "left adrenal gland"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_btcv",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "care2025-whs",
    "label": "care2025 whs",
    "description": "Cardiac CT and MRI from the CARE 2025 whole heart segmentation (WHS) track, with labels for the LV, RV, LA and RA blood cavities, LV myocardium, ascending aorta and pulmonary artery.",
    "modalities": [
      "CT",
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "Left Ventricular Blood Cavity (LV)",
      "Right Ventricular Blood Cavity (RV)",
      "Left Atrial Blood Cavity (LA)",
      "Right Atrial Blood Cavity (RA)",
      "Myocardium of the Left Ventricle (Myo)",
      "Ascending Aorta (AO)",
      "Pulmonary Artery (PA)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_care2025-whs",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "cc-tumor-heterogeneity",
    "label": "cc tumor heterogeneity",
    "description": "Pelvic T2-weighted MRI (presumably sagittal) of patients with advanced cervical cancer from the TCIA CC-Tumor-Heterogeneity collection, with segmentation of the cervix and the tumor.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "cervix",
      "cervical tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_cc-tumor-heterogeneity",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "chaos-mri",
    "label": "chaos mri",
    "description": "Abdominal MRI from the CHAOS challenge (Combined Healthy Abdominal Organ Segmentation, Tasks 3/5: MR liver / multi-organ) with segmentations of liver, right kidney, left kidney and spleen, acquired at Dokuz Eylül University Hospital (1.5T Philips).",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "right kidney",
      "left kidney",
      "spleen"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_chaos-mri",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "cirrmri600",
    "label": "cirrmri600",
    "description": "T1- and T2-weighted abdominal MRI from the CirrMRI600+ dataset (Istanbul University, Philips/Siemens 1.5T/3T) with whole-liver segmentation of cirrhotic patients and healthy controls.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_cirrmri600",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "covid-19-20",
    "label": "covid 19 20",
    "description": "Unenhanced chest CT of patients with RT-PCR-confirmed SARS-CoV-2 infection, with segmentations of all COVID-19 lung lesions, from the COVID-19-20 Lung CT Lesion Segmentation Challenge (MICCAI 2020).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "COVID-19 lung lesion"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_covid-19-20",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "crossmoda2022-cet1",
    "label": "crossmoda2022 cet1",
    "description": "Contrast-enhanced T1-weighted brain MRI (ceT1) of patients with vestibular schwannoma: the labelled source-domain training set of the crossMoDA 2022 challenge (Zenodo), 210 cases from London (crossmoda2021_ldn_*, the crossMoDA 2021 data derived from TCIA Vestibular-Schwannoma-SEG) and Tilburg (crossmoda2022_etz_*).",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "vestibular schwannoma",
      "cochlea"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_crossmoda2022-cet1",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "ctspine1k",
    "label": "ctspine1k",
    "description": "CT scans with vertebra-level segmentations (C1-L6) from the CTSpine1K dataset: 1005 volumes from four public sources (case prefixes COLONOG__ = TCIA CT COLONOGRAPHY, 784; HNSCC-3DCT-RT__ = TCIA HNSCC-3DCT-RT, 31; MSD-T10__ = Medical Segmentation Decathlon Task03 liver, 150; COVID-19__ = TCIA CT Images in COVID-19, 40).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "C1",
      "C2",
      "C3",
      "C4",
      "C5",
      "C6",
      "C7",
      "T1",
      "T2",
      "T3",
      "T4",
      "T5",
      "T6",
      "T7",
      "T8",
      "T9",
      "T10",
      "T11",
      "T12",
      "L1",
      "L2",
      "L3",
      "L4",
      "L5",
      "L6"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_ctspine1k",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "curvas",
    "label": "curvas",
    "description": "Contrast-enhanced portal venous phase abdominal CT from the CURVAS challenge (MICCAI 2024, University Hospital Erlangen) with segmentation of pancreas, kidneys (both in one label) and liver, each CT annotated independently by three radiologists.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "pancreas",
      "kidney",
      "liver"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_curvas",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "duke-liver",
    "label": "duke liver",
    "description": "Liver segmentation on abdominal MRI from the Duke Liver Dataset (DLDS) v2: all 310 segmentation series of 95 subjects (Duke University), covering axial in-phase, opposed-phase, pre-contrast fat-suppressed T1w and portal-venous contrast-enhanced T1w series, each with a manual liver mask.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_duke-liver",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "emidec",
    "label": "emidec",
    "description": "Short-axis delayed-enhancement (LGE, PSIR) cardiac MRI of the EMIDEC challenge (MICCAI 2020, University Hospital of Dijon) with segmentation of the left ventricle cavity, myocardium, myocardial infarction and no-reflow area.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "left ventricular cavity",
      "myocardium (including infarction and no-reflow)",
      "myocardial infarction",
      "no-reflow (microvascular obstruction)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_emidec",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "enhance-pet-1-6k-ct",
    "label": "enhance pet 1 6k ct",
    "description": "CT-only ENHANCE.PET 1.6k: 1683 whole-/total-body [18F]FDG-PET/CT studies from autoPET, Leipzig, Careggi and UC Davis, with 127 merged MOOSE anatomical labels: the 125 labels of the public release V2 plus brain and skull.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "WHOLEBODY"
    ],
    "segments": [
      "heart myocardium",
      "heart atrium left",
      "heart atrium right",
      "heart ventricle left",
      "heart ventricle right",
      "aorta",
      "iliac artery left",
      "iliac artery right",
      "iliac vena left",
      "iliac vena right",
      "inferior vena cava",
      "portal splenic vein",
      "pulmonary artery",
      "autochthon left",
      "autochthon right",
      "gluteus maximus left",
      "gluteus maximus right",
      "gluteus medius left",
      "gluteus medius right",
      "gluteus minimus left",
      "gluteus minimus right",
      "iliopsoas left",
      "iliopsoas right",
      "adrenal gland left",
      "adrenal gland right",
      "bladder",
      "gallbladder",
      "kidney left",
      "kidney right",
      "liver",
      "lung lower lobe left",
      "lung lower lobe right",
      "lung middle lobe right",
      "lung upper lobe left",
      "lung upper lobe right",
      "pancreas",
      "spleen",
      "stomach",
      "thyroid left",
      "thyroid right",
      "carpal left",
      "carpal right",
      "clavicle left",
      "clavicle right",
      "femur left",
      "femur right",
      "fibula left",
      "fibula right",
      "fingers left",
      "fingers right",
      "humerus left",
      "humerus right",
      "metacarpal left",
      "metacarpal right",
      "metatarsal left",
      "metatarsal right",
      "patella left",
      "patella right",
      "radius left",
      "radius right",
      "scapula left",
      "scapula right",
      "tarsal left",
      "tarsal right",
      "tibia left",
      "tibia right",
      "toes left",
      "toes right",
      "ulna left",
      "ulna right",
      "rib left 1",
      "rib left 2",
      "rib left 3",
      "rib left 4",
      "rib left 5",
      "rib left 6",
      "rib left 7",
      "rib left 8",
      "rib left 9",
      "rib left 10",
      "rib left 11",
      "rib left 12",
      "rib left 13",
      "rib right 1",
      "rib right 2",
      "rib right 3",
      "rib right 4",
      "rib right 5",
      "rib right 6",
      "rib right 7",
      "rib right 8",
      "rib right 9",
      "rib right 10",
      "rib right 11",
      "rib right 12",
      "rib right 13",
      "sternum",
      "vertebra C1",
      "vertebra C2",
      "vertebra C3",
      "vertebra C4",
      "vertebra C5",
      "vertebra C6",
      "vertebra C7",
      "vertebra T1",
      "vertebra T2",
      "vertebra T3",
      "vertebra T4",
      "vertebra T5",
      "vertebra T6",
      "vertebra T7",
      "vertebra T8",
      "vertebra T9",
      "vertebra T10",
      "vertebra T11",
      "vertebra T12",
      "vertebra L1",
      "vertebra L2",
      "vertebra L3",
      "vertebra L4",
      "vertebra L5",
      "vertebra L6",
      "hip left",
      "hip right",
      "sacrum",
      "brain",
      "skull"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_enhance-pet-1-6k-ct",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "fedbca",
    "label": "fedbca",
    "description": "Axial T2-weighted 3T pelvic MRI of 221 bladder cancer patients from four Chinese hospitals (FedBCa multicenter dataset) with a binary tumor label.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "bladder tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_fedbca",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "flare2022",
    "label": "flare2022",
    "description": "Abdominal CT with 13 organ labels (liver, kidneys, spleen, pancreas, aorta, inferior vena cava, adrenal glands, gallbladder, esophagus, stomach, duodenum).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "right kidney",
      "spleen",
      "pancreas",
      "aorta",
      "inferior vena cava",
      "right adrenal gland",
      "left adrenal gland",
      "gallbladder",
      "esophagus",
      "stomach",
      "duodenum",
      "left kidney"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_flare2022",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "hanseg-ct",
    "label": "hanseg ct",
    "description": "Head and neck CT of the 42 public training patients of the HaN-Seg dataset (University of Ljubljana and Institute of Oncology Ljubljana) with 30 organs at risk.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Spine"
    ],
    "segments": [
      "Left Carotid Artery",
      "Right Carotid Artery",
      "Arytenoids",
      "Mandible",
      "Brainstem",
      "Buccal Mucosa",
      "Oral Cavity",
      "Left Cochlea",
      "Right Cochlea",
      "Cricopharyngeal Inlet",
      "Cervical Esophagus",
      "Left Anterior Eyeball Segment",
      "Right Anterior Eyeball Segment",
      "Left Posterior Eyeball Segment",
      "Right Posterior Eyeball Segment",
      "Left Lacrimal Gland",
      "Right Lacrimal Gland",
      "Left Submandibular Gland",
      "Right Submandibular Gland",
      "Thyroid Gland",
      "Glottis",
      "Supraglottic Larynx",
      "Lips",
      "Optic Chiasm",
      "Left Optic Nerve",
      "Right Optic Nerve",
      "Left Parotid Gland",
      "Right Parotid Gland",
      "Pituitary Gland",
      "Spinal Cord"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_hanseg-ct",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "imagecas",
    "label": "imagecas",
    "description": "Coronary CT angiography (CTA) of 1000 patients with binary coronary artery segmentations, from the public ImageCAS dataset (released on Kaggle).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "coronary artery"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_imagecas",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "kipa2022",
    "label": "kipa2022",
    "description": "Abdominal CT angiography (CTA) of renal cancer patients with labels for renal vein, kidney, renal artery and kidney tumor from the MICCAI KiPA22 (Kidney PArsing) challenge.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "renal vein",
      "kidney",
      "renal artery",
      "tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_kipa2022",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "kits2019",
    "label": "kits2019",
    "description": "Contrast-enhanced (late arterial) abdominal CT with kidney and kidney tumor segmentations from the KiTS19 challenge (University of Minnesota).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "kidney",
      "kidney tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_kits2019",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "kits2021",
    "label": "kits2021",
    "description": "Contrast-enhanced (corticomedullary/late arterial phase) abdominal CT with kidney, kidney tumor and kidney cyst segmentations from the KiTS21 challenge (300 cases: the 210 KiTS19 training and 90 KiTS19 test patients, re-annotated).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "kidney",
      "kidney tumor",
      "kidney cyst"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_kits2021",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "kits2023",
    "label": "kits2023",
    "description": "Contrast-enhanced abdominal CT (corticomedullary and nephrogenic phase) with kidney, kidney tumor and kidney cyst segmentations from the KiTS23 challenge training set (489 cases, including the KiTS21 cases).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "kidney and masses",
      "tumor",
      "masses (tumor and cyst)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_kits2023",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "lidc-idri",
    "label": "lidc idri",
    "description": "Thoracic CT scans from the LIDC-IDRI collection (TCIA), one scan per patient (1010 cases), with lung nodule labels regenerated from the original reader annotations (TCIA LIDC-XML-only.zip): nodule = voxels inside the 'nodule >= 3 mm' outlines of at least 2 of the 4 readers, ignore = nodules outlined by only one reader and small (< 3 mm) nodules.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "lung nodule (>= 3 mm, outlined by at least 2 of 4 radiologists)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_lidc-idri",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "lld-mmri",
    "label": "lld mmri",
    "description": "Multi-phase liver MRI from the LLD-MMRI dataset (498 patients with focal liver lesions such as HCC, cholangiocarcinoma, metastases, cysts, hemangioma, FNH and abscess), with eight scans per patient (non-contrast, arterial, venous and delayed phase, T2WI, DWI, T1 in-phase and out-of-phase).",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver lesion"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_lld-mmri",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "mnms",
    "label": "mnms",
    "description": "Short-axis cine MRI from the M&Ms challenge (Multi-Centre, Multi-Vendor & Multi-Disease Cardiac Segmentation, MICCAI 2020) with segmentation of the left ventricle blood pool, left ventricle myocardium and right ventricle.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "left ventricle blood pool",
      "left ventricle myocardium",
      "right ventricle"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_mnms",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "mouse-tumor-ct",
    "label": "mouse tumor ct",
    "description": "Preclinical whole-body micro-CT (Siemens Inveon, 0.21 mm isotropic) of athymic nude mice with subcutaneous human xenograft tumors, with tumor segmentations (University of Copenhagen / Rigshospitalet).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "xenograft tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_mouse-tumor-ct",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "mre-bowel",
    "label": "mre bowel",
    "description": "Coronal HASTE (T2-weighted) MR enterography of 114 patients with inflammatory bowel disease, with radiologist annotation of ten bowel segments: stomach, duodenum, small intestine, appendix, cecum, ascending, transverse, descending and sigmoid colon, and rectum.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "stomach",
      "duodenum",
      "small intestine",
      "appendix",
      "cecum",
      "ascending colon",
      "transverse colon",
      "descending colon",
      "sigmoid colon",
      "rectum"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_mre-bowel",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-colon",
    "label": "msd colon",
    "description": "CT of patients undergoing resection of primary colon cancer at Memorial Sloan Kettering Cancer Center (many scans from referring outside institutions, heterogeneous protocols), with segmentations of the primary colon tumor.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "primary colon cancer"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-colon",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-heart",
    "label": "msd heart",
    "description": "Mono-modal 3D cardiac MRI (1.5T Philips Achieva, whole heart, single cardiac phase) with left atrium segmentations, provided by King's College London and originally released through the Left Atrial Segmentation Challenge 2013 (LASC'13).",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "left atrium"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-heart",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-hepaticvessel",
    "label": "msd hepaticvessel",
    "description": "Portal venous phase CT of patients with primary or metastatic liver tumors (cholangiocarcinoma, hepatocellular carcinoma, metastases) from Memorial Sloan Kettering Cancer Center, with segmentations of hepatic vessels and liver tumors.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "hepatic vessels",
      "liver tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-hepaticvessel",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-hippocampus",
    "label": "msd hippocampus",
    "description": "T1-weighted MPRAGE brain MRI, cropped around the hippocampus (about 35x50x35 voxels at 1 mm), of healthy adults and adults with non-affective psychotic disorders from the Psychiatric Genotype/Phenotype Project at Vanderbilt University Medical Center, with segmentations of the anterior (head) and posterior (body + tail) hippocampus.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "anterior hippocampus (head)",
      "posterior hippocampus (body and tail)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-hippocampus",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-liver",
    "label": "msd liver",
    "description": "Contrast-enhanced abdominal CT (mostly portal venous phase) of patients with primary liver cancer or liver metastases, with segmentations of the liver and liver tumors.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "liver tumor"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-liver",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-lung",
    "label": "msd lung",
    "description": "Thin-section chest CT of patients with non-small cell lung cancer (Stanford University, publicly available on TCIA as NSCLC Radiogenomics) with lung tumor segmentations.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "lung tumor (non-small cell lung cancer)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-lung",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-pancreas",
    "label": "msd pancreas",
    "description": "Portal venous phase CT of patients undergoing resection of pancreatic masses (intraductal papillary mucinous neoplasms, pancreatic neuroendocrine tumors or pancreatic ductal adenocarcinoma) from Memorial Sloan Kettering Cancer Center, with segmentations of the pancreas and the pancreatic mass (cyst or tumor).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "pancreas",
      "pancreatic mass (cyst or tumor)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-pancreas",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "msd-spleen",
    "label": "msd spleen",
    "description": "Portal venous phase CT of patients undergoing chemotherapy for liver metastases at Memorial Sloan Kettering Cancer Center, with spleen segmentations.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "spleen"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_msd-spleen",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "nci-isbi2013",
    "label": "nci isbi2013",
    "description": "Axial T2-weighted prostate MRI from the NCI-ISBI 2013 challenge (TCIA), with expert segmentations of the peripheral zone and central gland.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Pelvis"
    ],
    "segments": [
      "peripheral zone",
      "central gland (transition and central zone)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_nci-isbi2013",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "nih-pancreas-ct",
    "label": "nih pancreas ct",
    "description": "Contrast-enhanced abdominal CT of the NIH Clinical Center Pancreas-CT collection (TCIA; healthy kidney donors and patients without major abdominal pathology or pancreatic cancer) with manual pancreas segmentations.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "pancreas"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_nih-pancreas-ct",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "nsclc-radiomics",
    "label": "nsclc radiomics",
    "description": "Chest CT scans of non-small cell lung cancer patients with primary lung tumor segmentations from two TCIA collections: NSCLC-Radiomics (415 scans, radiation-oncologist GTV delineations) and NSCLC-Radiogenomics (88 scans).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "non-small cell lung cancer"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_nsclc-radiomics",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "panorama",
    "label": "panorama",
    "description": "Contrast-enhanced abdominal CT from the PANORAMA challenge public training and development set (pancreatic ductal adenocarcinoma detection), with PDAC lesion, veins, arteries, pancreas parenchyma, pancreatic duct and common bile duct labels.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "pancreatic ductal adenocarcinoma (PDAC) lesion",
      "Veins",
      "Arteries",
      "Pancreas parenchyma",
      "Pancreatic duct",
      "Common bile duct"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_panorama",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "parse2022",
    "label": "parse2022",
    "description": "Contrast-enhanced CT pulmonary angiography (dual-source 64-slice CT, Harbin Medical University) from the PARSE 2022 challenge (Pulmonary ARtery SEgmentation, MICCAI 2022) with segmentation of the pulmonary artery tree.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "pulmonary artery"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_parse2022",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "pddca",
    "label": "pddca",
    "description": "Head and neck CT from the RTOG 0522 trial (TCIA Head-Neck Cetuximab collection) with organ-at-risk contours re-drawn by the PDDCA team (MICCAI 2015 Head and Neck Auto-Segmentation Challenge): brainstem, optic chiasm, mandible, left/right optic nerves, parotid and submandibular glands.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "brainstem",
      "optic chiasm",
      "mandible",
      "left optic nerve",
      "right optic nerve",
      "left parotid gland",
      "right parotid gland",
      "left submandibular gland",
      "right submandibular gland"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_pddca",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "promise12",
    "label": "promise12",
    "description": "Transversal T2-weighted prostate MRI from the MICCAI 2012 PROMISE12 challenge (multi-center, multi-vendor, 1.5T and 3T, with and without endorectal coil) with whole-gland prostate segmentations.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Pelvis"
    ],
    "segments": [
      "prostate (whole gland)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_promise12",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "ribfrac",
    "label": "ribfrac",
    "description": "Chest-abdomen CT of the MICCAI 2020 RibFrac challenge with rib fracture segmentations: the 500 labeled cases (420 training and 80 validation cases of the challenge).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "rib fracture"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_ribfrac",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "segrap2023",
    "label": "segrap2023",
    "description": "Non-contrast head and neck CT of the 120 training patients (nasopharyngeal carcinoma, Sichuan Cancer Hospital) of the SegRap2023 challenge, Task 1: 45 organs at risk encoded as the 54 non-overlapping sub-part labels of the official release (overlaps between neighbouring OARs, e.g.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Spine"
    ],
    "segments": [
      "brain",
      "brainstem",
      "optic chiasm",
      "left temporal lobe",
      "right temporal lobe",
      "overlap of left temporal lobe and left hippocampus",
      "overlap of right temporal lobe and right hippocampus",
      "left hippocampus",
      "right hippocampus",
      "left eye",
      "right eye",
      "left lens",
      "right lens",
      "left optic nerve",
      "right optic nerve",
      "left middle ear",
      "right middle ear",
      "left internal auditory canal",
      "right internal auditory canal",
      "overlap of left middle ear and left tympanic cavity",
      "overlap of right middle ear and right tympanic cavity",
      "left tympanic cavity",
      "right tympanic cavity",
      "overlap of left middle ear and left vestibule and semicircular canals",
      "overlap of right middle ear and right vestibule and semicircular canals",
      "left vestibule and semicircular canals",
      "right vestibule and semicircular canals",
      "left cochlea",
      "right cochlea",
      "overlap of left middle ear and left Eustachian tube bone",
      "overlap of right middle ear and right Eustachian tube bone",
      "left Eustachian tube bone",
      "right Eustachian tube bone",
      "pituitary gland",
      "oral cavity",
      "left mandible",
      "right mandible",
      "left submandibular gland",
      "right submandibular gland",
      "left parotid gland",
      "right parotid gland",
      "left mastoid",
      "right mastoid",
      "left temporomandibular joint",
      "right temporomandibular joint",
      "spinal cord",
      "esophagus",
      "larynx",
      "glottic larynx",
      "supraglottic larynx",
      "overlap of larynx and pharyngeal constrictor muscle",
      "pharyngeal constrictor muscle",
      "thyroid gland",
      "trachea"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_segrap2023",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "segthor",
    "label": "segthor",
    "description": "Thoracic CT (with or without IV contrast) of non-small cell lung cancer patients referred for radiotherapy at Centre Henri Becquerel, Rouen, from the SegTHOR challenge (ISBI 2019), with manual segmentation of four organs at risk: esophagus, heart, trachea and aorta.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "esophagus",
      "heart",
      "trachea",
      "aorta"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_segthor",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "soft-tissue-sarcoma",
    "label": "soft tissue sarcoma",
    "description": "MRI of 51 patients with histologically proven soft-tissue sarcomas of the extremities from the TCIA Soft-tissue-Sarcoma collection (McGill University), with tumour mass (2) and peritumoral edema (1) labels converted from the RTSTRUCT contours GTV_Mass and GTV_Edema.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "peritumoral edema",
      "tumor mass"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_soft-tissue-sarcoma",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "spider",
    "label": "spider",
    "description": "Sagittal lumbar spine MRI (T1, T2 and T2-SPACE series; 218 patients with low back pain from four Dutch hospitals) of the SPIDER dataset/challenge with segmentations of vertebrae, intervertebral discs and the spinal canal.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Spine"
    ],
    "segments": [
      "vertebra 1 (counted from the bottom: vertebra 1 is the most caudal lumbar vertebra, usually L5)",
      "vertebra 2 (counted from the bottom)",
      "vertebra 3 (counted from the bottom)",
      "vertebra 4 (counted from the bottom)",
      "vertebra 5 (counted from the bottom)",
      "vertebra 6 (counted from the bottom)",
      "vertebra 7 (counted from the bottom)",
      "vertebra 8 (counted from the bottom)",
      "vertebra 9 (counted from the bottom)",
      "spinal canal",
      "disc below vertebra 1",
      "disc below vertebra 2",
      "disc below vertebra 3",
      "disc below vertebra 4",
      "disc below vertebra 5",
      "disc below vertebra 6",
      "disc below vertebra 7",
      "disc below vertebra 8",
      "disc below vertebra 9"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_spider",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "tom500",
    "label": "tom500",
    "description": "Orbital T2-weighted MRI of patients with thyroid eye disease (TOM500, Shanghai Ninth People's Hospital) with segmentations of nine orbital structures: five extraocular muscles, optic nerve, orbital fat, lacrimal gland and eyeball.",
    "modalities": [
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "superior rectus",
      "lateral rectus",
      "medial rectus",
      "inferior rectus",
      "optic nerve",
      "orbital fat",
      "lacrimal gland",
      "superior oblique",
      "eyeball"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_tom500",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "toothfairy2",
    "label": "toothfairy2",
    "description": "Maxillofacial cone-beam CT (CBCT, 0.3 mm isotropic, HU-scaled) of the 480 training volumes of the ToothFairy2 challenge (MICCAI 2024, University of Modena and Reggio Emilia; set A 417 \"P\" volumes, set B 63 \"F\" volumes with larger field of view) with 42 classes: jaws, inferior alveolar canals, maxillary sinuses, pharynx, bridges, crowns, implants and all 32 teeth.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "Lower Jawbone",
      "Upper Jawbone",
      "Left Inferior Alveolar Canal",
      "Right Inferior Alveolar Canal",
      "Left Maxillary Sinus",
      "Right Maxillary Sinus",
      "Pharynx",
      "Bridge",
      "Crown",
      "Implant",
      "Upper Right Central Incisor",
      "Upper Right Lateral Incisor",
      "Upper Right Canine",
      "Upper Right First Premolar",
      "Upper Right Second Premolar",
      "Upper Right First Molar",
      "Upper Right Second Molar",
      "Upper Right Third Molar (Wisdom Tooth)",
      "Upper Left Central Incisor",
      "Upper Left Lateral Incisor",
      "Upper Left Canine",
      "Upper Left First Premolar",
      "Upper Left Second Premolar",
      "Upper Left First Molar",
      "Upper Left Second Molar",
      "Upper Left Third Molar (Wisdom Tooth)",
      "Lower Left Central Incisor",
      "Lower Left Lateral Incisor",
      "Lower Left Canine",
      "Lower Left First Premolar",
      "Lower Left Second Premolar",
      "Lower Left First Molar",
      "Lower Left Second Molar",
      "Lower Left Third Molar (Wisdom Tooth)",
      "Lower Right Central Incisor",
      "Lower Right Lateral Incisor",
      "Lower Right Canine",
      "Lower Right First Premolar",
      "Lower Right Second Premolar",
      "Lower Right First Molar",
      "Lower Right Second Molar",
      "Lower Right Third Molar (Wisdom Tooth)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_toothfairy2",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "toothfairy3",
    "label": "toothfairy3",
    "description": "Maxillofacial cone-beam CT (CBCT, 0.3 mm isotropic, HU) of the 532 training volumes of the ToothFairy3 challenge (ODIN2025 at MICCAI 2025, University of Modena and Reggio Emilia; sets A/B = ToothFairy2 volumes, set C = 52 new volumes from a different scanner) with 77 classes: jaws, inferior alveolar, incisive and lingual canals, maxillary sinuses, pharynx, bridges, crowns, implants, all 32 teeth and their pulps.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "Lower Jawbone",
      "Upper Jawbone",
      "Left Inferior Alveolar Canal",
      "Right Inferior Alveolar Canal",
      "Left Maxillary Sinus",
      "Right Maxillary Sinus",
      "Pharynx",
      "Bridge",
      "Crown",
      "Implant",
      "Upper Right Central Incisor",
      "Upper Right Lateral Incisor",
      "Upper Right Canine",
      "Upper Right First Premolar",
      "Upper Right Second Premolar",
      "Upper Right First Molar",
      "Upper Right Second Molar",
      "Upper Right Third Molar (Wisdom Tooth)",
      "Upper Left Central Incisor",
      "Upper Left Lateral Incisor",
      "Upper Left Canine",
      "Upper Left First Premolar",
      "Upper Left Second Premolar",
      "Upper Left First Molar",
      "Upper Left Second Molar",
      "Upper Left Third Molar (Wisdom Tooth)",
      "Lower Left Central Incisor",
      "Lower Left Lateral Incisor",
      "Lower Left Canine",
      "Lower Left First Premolar",
      "Lower Left Second Premolar",
      "Lower Left First Molar",
      "Lower Left Second Molar",
      "Lower Left Third Molar (Wisdom Tooth)",
      "Lower Right Central Incisor",
      "Lower Right Lateral Incisor",
      "Lower Right Canine",
      "Lower Right First Premolar",
      "Lower Right Second Premolar",
      "Lower Right First Molar",
      "Lower Right Second Molar",
      "Lower Right Third Molar (Wisdom Tooth)",
      "Left Mandibular Incisive Canal",
      "Right Mandibular Incisive Canal",
      "Lingual Canal",
      "Upper Right Central Incisor Pulp",
      "Upper Right Lateral Incisor Pulp",
      "Upper Right Canine Pulp",
      "Upper Right First Premolar Pulp",
      "Upper Right Second Premolar Pulp",
      "Upper Right First Molar Pulp",
      "Upper Right Second Molar Pulp",
      "Upper Right Third Molar (Wisdom Tooth) Pulp",
      "Upper Left Central Incisor Pulp",
      "Upper Left Lateral Incisor Pulp",
      "Upper Left Canine Pulp",
      "Upper Left First Premolar Pulp",
      "Upper Left Second Premolar Pulp",
      "Upper Left First Molar Pulp",
      "Upper Left Second Molar Pulp",
      "Upper Left Third Molar (Wisdom Tooth) Pulp",
      "Lower Left Central Incisor Pulp",
      "Lower Left Lateral Incisor Pulp",
      "Lower Left Canine Pulp",
      "Lower Left First Premolar Pulp",
      "Lower Left Second Premolar Pulp",
      "Lower Left First Molar Pulp",
      "Lower Left Second Molar Pulp",
      "Lower Left Third Molar (Wisdom Tooth) Pulp",
      "Lower Right Central Incisor Pulp",
      "Lower Right Lateral Incisor Pulp",
      "Lower Right Canine Pulp",
      "Lower Right First Premolar Pulp",
      "Lower Right Second Premolar Pulp",
      "Lower Right First Molar Pulp",
      "Lower Right Second Molar Pulp",
      "Lower Right Third Molar (Wisdom Tooth) Pulp"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_toothfairy3",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "topcow2024",
    "label": "topcow2024",
    "description": "Multiclass segmentation of 13 Circle of Willis vessel components (BA, PCAs, ICAs, MCAs, Pcoms, Acom, ACAs, 3rd-A2) in brain CT angiography and MR angiography.",
    "modalities": [
      "CT",
      "MR"
    ],
    "category": "Segmentation",
    "bodyParts": [],
    "segments": [
      "basilar artery",
      "right posterior cerebral artery",
      "left posterior cerebral artery",
      "right internal carotid artery",
      "right middle cerebral artery",
      "left internal carotid artery",
      "left middle cerebral artery",
      "right posterior communicating artery",
      "left posterior communicating artery",
      "anterior communicating artery",
      "right anterior cerebral artery",
      "left anterior cerebral artery",
      "third A2 segment (accessory anterior cerebral artery)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_topcow2024",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "totalsegmentator-ct",
    "label": "totalsegmentator ct",
    "description": "Preliminary model, to be replaced by a newer version.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "WHOLEBODY"
    ],
    "segments": [
      "spleen",
      "kidney right",
      "kidney left",
      "gallbladder",
      "liver",
      "stomach",
      "pancreas",
      "adrenal gland right",
      "adrenal gland left",
      "lung upper lobe left",
      "lung lower lobe left",
      "lung upper lobe right",
      "lung middle lobe right",
      "lung lower lobe right",
      "esophagus",
      "trachea",
      "thyroid gland",
      "small bowel",
      "duodenum",
      "colon",
      "urinary bladder",
      "prostate",
      "kidney cyst left",
      "kidney cyst right",
      "sacrum",
      "vertebra L6",
      "vertebra L5",
      "vertebra L4",
      "vertebra L3",
      "vertebra L2",
      "vertebra L1",
      "vertebra T12",
      "vertebra T11",
      "vertebra T10",
      "vertebra T9",
      "vertebra T8",
      "vertebra T7",
      "vertebra T6",
      "vertebra T5",
      "vertebra T4",
      "vertebra T3",
      "vertebra T2",
      "vertebra T1",
      "vertebra C7",
      "vertebra C6",
      "vertebra C5",
      "vertebra C4",
      "vertebra C3",
      "vertebra C2",
      "vertebra C1",
      "heart",
      "aorta",
      "pulmonary vein",
      "brachiocephalic trunk",
      "subclavian artery right",
      "subclavian artery left",
      "common carotid artery right",
      "common carotid artery left",
      "brachiocephalic vein left",
      "brachiocephalic vein right",
      "atrial appendage left",
      "superior vena cava",
      "inferior vena cava",
      "portal vein and splenic vein",
      "iliac artery left",
      "iliac artery right",
      "iliac vein left",
      "iliac vein right",
      "humerus left",
      "humerus right",
      "scapula left",
      "scapula right",
      "clavicle left",
      "clavicle right",
      "femur left",
      "femur right",
      "hip left",
      "hip right",
      "spinal cord",
      "gluteus maximus left",
      "gluteus maximus right",
      "gluteus medius left",
      "gluteus medius right",
      "gluteus minimus left",
      "gluteus minimus right",
      "autochthonous back muscles left",
      "autochthonous back muscles right",
      "iliopsoas left",
      "iliopsoas right",
      "brain",
      "skull",
      "rib left 1",
      "rib left 2",
      "rib left 3",
      "rib left 4",
      "rib left 5",
      "rib left 6",
      "rib left 7",
      "rib left 8",
      "rib left 9",
      "rib left 10",
      "rib left 11",
      "rib left 12",
      "rib right 1",
      "rib right 2",
      "rib right 3",
      "rib right 4",
      "rib right 5",
      "rib right 6",
      "rib right 7",
      "rib right 8",
      "rib right 9",
      "rib right 10",
      "rib right 11",
      "rib right 12",
      "sternum",
      "costal cartilages"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_totalsegmentator-ct",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "trials2025-task3",
    "label": "trials2025 task3",
    "description": "Four-phase abdominal CT (non-contrast, arterial, portal venous, delayed) of 80 patients from the TriALS 2025 challenge (Task 3; multi-centre; the 80 patients of the TriALS release on Hugging Face, including the 60 Ain Shams patients of the TriALS 2024 training set).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver lesion",
      "liver (TotalSegmentator prediction)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_trials2025-task3",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "veela",
    "label": "veela",
    "description": "Contrast-enhanced upper-abdominal CT (portal venous phase) of healthy potential living liver donors from Dokuz Eylul University, with segmentations of the liver, hepatic veins and portal veins from the VEELA 2025 challenge.",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "hepatic veins",
      "portal veins"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_veela",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "verse2019",
    "label": "verse2019",
    "description": "Spine CT (multi-detector CT, TUM Munich) of the VerSe 2019 challenge (MICCAI 2019) with vertebra-level segmentations (C1-L6).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Spine"
    ],
    "segments": [
      "C1 vertebra",
      "C2 vertebra",
      "C3 vertebra",
      "C4 vertebra",
      "C5 vertebra",
      "C6 vertebra",
      "C7 vertebra",
      "T1 vertebra",
      "T2 vertebra",
      "T3 vertebra",
      "T4 vertebra",
      "T5 vertebra",
      "T6 vertebra",
      "T7 vertebra",
      "T8 vertebra",
      "T9 vertebra",
      "T10 vertebra",
      "T11 vertebra",
      "T12 vertebra",
      "L1 vertebra",
      "L2 vertebra",
      "L3 vertebra",
      "L4 vertebra",
      "L5 vertebra",
      "L6 vertebra (sixth lumbar vertebra, anatomical variant)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_verse2019",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "verse2020",
    "label": "verse2020",
    "description": "Spine CT (multi-detector CT, multi-vendor) of the VerSe 2020 challenge (MICCAI 2020) with vertebra-level segmentations (C1-L6, T13).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Chest"
    ],
    "segments": [
      "C1 vertebra",
      "C2 vertebra",
      "C3 vertebra",
      "C4 vertebra",
      "C5 vertebra",
      "C6 vertebra",
      "C7 vertebra",
      "T1 vertebra",
      "T2 vertebra",
      "T3 vertebra",
      "T4 vertebra",
      "T5 vertebra",
      "T6 vertebra",
      "T7 vertebra",
      "T8 vertebra",
      "T9 vertebra",
      "T10 vertebra",
      "T11 vertebra",
      "T12 vertebra",
      "L1 vertebra",
      "L2 vertebra",
      "L3 vertebra",
      "L4 vertebra",
      "L5 vertebra",
      "L6 vertebra (sixth lumbar vertebra, anatomical variant)",
      "sacrum",
      "coccyx",
      "T13 vertebra (thirteenth thoracic vertebra, anatomical variant)"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_verse2020",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  },
  {
    "name": "word",
    "label": "word",
    "description": "Abdominal CT scans (radiotherapy patients, single Chinese center) with 16 organ labels from the WORD dataset (liver, spleen, kidneys, stomach, gallbladder, esophagus, pancreas, duodenum, colon, intestine, adrenal glands, rectum, bladder, femoral heads).",
    "modalities": [
      "CT"
    ],
    "category": "Segmentation",
    "bodyParts": [
      "Abdomen"
    ],
    "segments": [
      "liver",
      "spleen",
      "left kidney",
      "right kidney",
      "stomach",
      "gallbladder",
      "esophagus",
      "pancreas",
      "duodenum",
      "colon",
      "intestine",
      "adrenal",
      "rectum",
      "bladder",
      "Head of femur L",
      "Head of femur R"
    ],
    "githubUrl": "https://github.com/MIC-DKFZ/nnUNet",
    "websiteUrl": "https://huggingface.co/MIC-DKFZ/nnUNet_word",
    "cite": "Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation. Nature Methods.",
    "citeUrl": "https://doi.org/10.1038/s41592-020-01008-z"
  }
] as NnunetModelDef[]);

function modalityTokens(entry: string): string[] {
  return String(entry || '')
    .split('|')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
    .map((t) => (t === 'MRI' ? 'MR' : t === 'PET' ? 'PT' : t === 'CTAC' ? 'CT' : t));
}

function modelMatchesModality(model: NnunetModelDef, modality: string): boolean {
  const want = modality.trim().toUpperCase();
  if (!want) return true;
  const normalizedWant =
    want === 'MRI' ? 'MR' : want === 'PET' ? 'PT' : want === 'CTAC' ? 'CT' : want;
  return model.modalities.some((m) => modalityTokens(m).includes(normalizedWant));
}

/** Filter nnU-Net models by open-study modality. Null/empty → all models. */
export function listNnunetModelsForModality(
  modality: string | null | undefined,
): NnunetModelDef[] {
  const raw = String(modality || '').trim();
  if (!raw) return [...NNUNET_MODELS];
  return NNUNET_MODELS.filter((m) => modelMatchesModality(m, raw));
}

export function listNnunetBodyPartsForModels(
  models: readonly NnunetModelDef[],
): string[] {
  return listMhubBodyPartsForModels(models);
}

export function listNnunetModelsForBodyPart(
  models: readonly NnunetModelDef[],
  bodyPart: string | null | undefined,
): NnunetModelDef[] {
  return listMhubModelsForBodyPart(models, bodyPart);
}

export function normalizeNnunetAnatomyTerms(
  query: string | null | undefined,
): string[] {
  return normalizeMhubAnatomyTerms(query);
}

export function findNnunetModelsForAnatomy(
  query: string | null | undefined,
  models: readonly NnunetModelDef[] = NNUNET_MODELS,
): NnunetModelDef[] {
  return findMhubModelsForAnatomy(query, models);
}

export function inferNnunetBodyPartFromText(
  text: string | null | undefined,
): string {
  const inferred = inferMhubBodyPartFromText(text);
  if (inferred === 'Lung') return 'Chest';
  if (inferred === 'Kidney' || inferred === 'Liver') return 'Abdomen';
  if (inferred === 'Prostate') return 'Pelvis';
  return inferred;
}

export function nnunetContextHintsFromImagingStudy(
  context: unknown[] | null | undefined,
): { modality: string; description: string; bodyPart: string } {
  const hints = mhubContextHintsFromImagingStudy(context);
  return {
    ...hints,
    bodyPart: inferNnunetBodyPartFromText(hints.description) || hints.bodyPart,
  };
}
