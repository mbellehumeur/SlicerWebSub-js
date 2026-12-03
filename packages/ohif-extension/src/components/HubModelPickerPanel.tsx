import React, { useEffect, useMemo, useState } from 'react';
import {
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ohif/ui-next';
import {
  formatModelModalities,
  type MhubModelDef,
} from '@slicer-hub/websub-worker-clients';

export type HubModelPickerModel = MhubModelDef;

export type HubModelPickerState = {
  modalityModelsCount: number;
  filteredCount: number;
  selectedAllowed: string[];
};

export type HubModelPickerPanelProps = {
  /** Brand shown in empty/gating copy, e.g. ``MHub`` or ``EUCAIM``. */
  brandLabel: string;
  /** Prefix for control ids (``ec-mhub``, ``ec-eucaim``). */
  idPrefix: string;
  modality: string;
  /** Catalog modalities for empty-study copy, e.g. ``CT/MR/PT/CR/SM``. */
  modalitySummary?: string;
  studyDescription?: string;
  listForModality: (modality: string | null | undefined) => HubModelPickerModel[];
  listBodyParts: (models: HubModelPickerModel[]) => string[];
  listForBodyPart: (
    models: HubModelPickerModel[],
    bodyPart: string | null | undefined
  ) => HubModelPickerModel[];
  findByAnatomy: (
    query: string | null | undefined,
    models: HubModelPickerModel[]
  ) => HubModelPickerModel[];
  inferBodyPart: (text: string | null | undefined) => string;
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onStateChange?: (state: HubModelPickerState) => void;
};

/**
 * Shared Evidence Creator model picker (modality / body part / anatomy / checkboxes).
 * Used for both MHub and EUCAIM catalogs.
 */
function HubModelPickerPanel({
  brandLabel,
  idPrefix,
  modality,
  modalitySummary = '',
  studyDescription = '',
  listForModality,
  listBodyParts,
  listForBodyPart,
  findByAnatomy,
  inferBodyPart,
  selected,
  onSelectedChange,
  onStateChange,
}: HubModelPickerPanelProps) {
  const [bodyPart, setBodyPart] = useState('');
  const [bodyPartUserSet, setBodyPartUserSet] = useState(false);
  const [findQuery, setFindQuery] = useState('');

  const autoBodyPart = useMemo(
    () => inferBodyPart(studyDescription),
    [inferBodyPart, studyDescription]
  );
  const modalityModels = useMemo(
    () => listForModality(modality || null),
    [listForModality, modality]
  );
  const bodyParts = useMemo(
    () => listBodyParts(modalityModels),
    [listBodyParts, modalityModels]
  );
  const effectiveBodyPart = useMemo(() => {
    if (bodyPart && bodyParts.some(bp => bp === bodyPart)) {
      return bodyPart;
    }
    if (
      !bodyPartUserSet &&
      autoBodyPart &&
      bodyParts.some(bp => bp === autoBodyPart)
    ) {
      return autoBodyPart;
    }
    return '';
  }, [bodyPart, bodyParts, bodyPartUserSet, autoBodyPart]);

  const filteredModels = useMemo(() => {
    let filtered = listForBodyPart(modalityModels, effectiveBodyPart);
    if (findQuery.trim()) {
      filtered = findByAnatomy(findQuery, filtered);
    }
    return filtered;
  }, [
    listForBodyPart,
    findByAnatomy,
    modalityModels,
    effectiveBodyPart,
    findQuery,
  ]);

  const selectedAllowed = useMemo(() => {
    const allowed = new Set(filteredModels.map(m => m.name));
    return selected.filter(name => allowed.has(name));
  }, [filteredModels, selected]);

  const contextNote = useMemo(() => {
    const bits: string[] = [];
    if (modality) bits.push(modality);
    if (effectiveBodyPart) {
      bits.push(
        effectiveBodyPart === 'WHOLEBODY' ? 'Whole body' : effectiveBodyPart
      );
    }
    if (findQuery.trim()) {
      bits.push(`anatomy “${findQuery.trim()}”`);
    }
    if (!bits.length) return '';
    const fromCtx =
      !bodyPartUserSet &&
      effectiveBodyPart &&
      effectiveBodyPart === autoBodyPart;
    return fromCtx
      ? `Filtered for ${bits.join(' · ')} (from open study).`
      : `Filtered for ${bits.join(' · ')}.`;
  }, [
    modality,
    effectiveBodyPart,
    findQuery,
    bodyPartUserSet,
    autoBodyPart,
  ]);

  useEffect(() => {
    const allowed = new Set(filteredModels.map(m => m.name));
    const next = selected.filter(name => allowed.has(name));
    if (next.length !== selected.length) {
      onSelectedChange(next);
    }
  }, [filteredModels, selected, onSelectedChange]);

  const selectedAllowedKey = selectedAllowed.join('\0');
  useEffect(() => {
    onStateChange?.({
      modalityModelsCount: modalityModels.length,
      filteredCount: filteredModels.length,
      selectedAllowed,
    });
    // selectedAllowedKey tracks membership without depending on array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional key gate
  }, [
    onStateChange,
    modalityModels.length,
    filteredModels.length,
    selectedAllowedKey,
  ]);

  const bodyPartId = `${idPrefix}-body-part`;
  const findId = `${idPrefix}-find`;

  return (
    <div className="hub-ec-model-picker">
      <div className="hub-ec-model-picker-filters">
        <span className="hub-ec-model-picker-filter">
          Study modality:{' '}
          <strong>
            {modality ||
              (modalitySummary
                ? `none (showing all · ${modalitySummary})`
                : 'none (showing all)')}
          </strong>
        </span>
        <span className="hub-ec-model-picker-filter">
          <Label htmlFor={bodyPartId}>Body part examined</Label>
          <Select
            value={effectiveBodyPart || '__all__'}
            onValueChange={value => {
              const next = value === '__all__' ? '' : value;
              setBodyPartUserSet(true);
              setBodyPart(next);
            }}
            disabled={!bodyParts.length}
          >
            <SelectTrigger
              id={bodyPartId}
              aria-label={`${brandLabel} body part examined`}
              className="min-w-[9rem]"
            >
              <SelectValue placeholder="All body parts" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="__all__">All body parts</SelectItem>
              {bodyParts.map(bp => (
                <SelectItem key={bp} value={bp}>
                  {bp === 'WHOLEBODY' ? 'Whole body' : bp}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
      </div>
      {contextNote ? (
        <p className="hub-ec-model-picker-context-note">{contextNote}</p>
      ) : null}
      <div className="hub-ec-model-picker-find-row">
        <Label htmlFor={findId}>Find models by anatomy</Label>
        <input
          id={findId}
          type="search"
          value={findQuery}
          placeholder="e.g. liver kidney"
          onChange={event => setFindQuery(event.target.value)}
          aria-label={`Find ${brandLabel} models by anatomy`}
        />
      </div>
      <div
        className="hub-ec-model-picker-model-list"
        role="group"
        aria-label={`Applicable ${brandLabel} models`}
      >
        {!modalityModels.length ? (
          <p className="hub-ec-model-picker-empty">
            {modality
              ? `No ${brandLabel} models support ${modality} for the open study.`
              : `No ${brandLabel} models in catalog.`}
          </p>
        ) : !filteredModels.length ? (
          <p className="hub-ec-model-picker-empty">
            {findQuery.trim()
              ? `No ${brandLabel} models match anatomy “${findQuery.trim()}”.`
              : effectiveBodyPart
                ? `No ${brandLabel} models for body part “${effectiveBodyPart}”.`
                : `No ${brandLabel} models match the current filters.`}
          </p>
        ) : (
          filteredModels.map(model => {
            const checked = selectedAllowed.includes(model.name);
            const github = String(model.githubUrl || '').trim();
            const website = String(model.websiteUrl || '').trim();
            const cite = String(model.cite || '').trim();
            const citeUrl = String(model.citeUrl || '').trim();
            const desc = String(model.description || '').trim();
            const mods = formatModelModalities(model.modalities);
            return (
              <label key={model.name} className="hub-ec-model-picker-model">
                <input
                  type="checkbox"
                  value={model.name}
                  checked={checked}
                  onChange={event => {
                    const on = event.target.checked;
                    if (on) {
                      onSelectedChange(
                        selected.includes(model.name)
                          ? selected
                          : [...selected, model.name]
                      );
                    } else {
                      onSelectedChange(
                        selected.filter(name => name !== model.name)
                      );
                    }
                  }}
                />
                <span className="hub-ec-model-picker-model-body">
                  <span className="hub-ec-model-picker-model-label">
                    {model.label}
                    {mods ? (
                      <span className="hub-ec-model-picker-model-mods">
                        {mods}
                      </span>
                    ) : null}
                  </span>
                  {desc ? (
                    <span className="hub-ec-model-picker-model-desc">{desc}</span>
                  ) : null}
                  {github || website || cite || citeUrl ? (
                    <span
                      className="hub-ec-model-picker-model-links"
                      onClick={event => event.stopPropagation()}
                      onMouseDown={event => event.stopPropagation()}
                    >
                      {github ? (
                        <a
                          className="hub-ec-model-picker-model-link"
                          href={github}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          GitHub
                        </a>
                      ) : null}
                      {website ? (
                        <a
                          className="hub-ec-model-picker-model-link"
                          href={website}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Website
                        </a>
                      ) : null}
                      {citeUrl ? (
                        <a
                          className="hub-ec-model-picker-model-link"
                          href={citeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={cite || undefined}
                        >
                          Cite
                        </a>
                      ) : cite ? (
                        <span
                          className="hub-ec-model-picker-model-cite"
                          title={cite}
                        >
                          Cite
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

export default HubModelPickerPanel;
