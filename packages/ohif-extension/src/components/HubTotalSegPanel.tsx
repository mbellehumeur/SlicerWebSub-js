import React, { useEffect, useState } from 'react';
import {
  TOTAL_SEG_GROUP_LABELS,
  defaultTaskId,
  getTotalSegTask,
  groupsForModality,
  normalizeStudyModality,
  searchClasses,
  taskOptionLabel,
  tasksInGroup,
  type TotalSegClassHit,
  type TotalSegModality,
} from '@slicer-hub/websub-worker-clients';

export type HubTotalSegPanelProps = {
  /** Open-study modality (CT / MR / …). */
  modality: string;
  task: string;
  onTaskChange: (taskId: string) => void;
  disabled?: boolean;
};

type ResolvedModality =
  | { modality: TotalSegModality; assumed: boolean; reason: string }
  | { modality: null; assumed: false; reason: string };

function resolveTotalSegModality(studyModality: string): ResolvedModality {
  const m = normalizeStudyModality(studyModality);
  if (!m) {
    return { modality: 'CT', assumed: true, reason: '' };
  }
  if (m === 'CT' || m === 'CBCT') {
    return { modality: 'CT', assumed: false, reason: '' };
  }
  if (m === 'MR') {
    return { modality: 'MR', assumed: false, reason: '' };
  }
  return {
    modality: null,
    assumed: false,
    reason: `TotalSegmentator requires a CT or MR study (open study modality: ${m}).`,
  };
}

const PANEL_STYLES = `
.hub-ec-totalseg-panel {
  margin: 8px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hub-ec-totalseg-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: hsl(var(--foreground));
}
.hub-ec-totalseg-row label {
  font-weight: 600;
  min-width: 4.5rem;
  margin: 0;
}
.hub-ec-totalseg-row select,
.hub-ec-totalseg-row input[type='search'] {
  flex: 1;
  min-width: 12rem;
  max-width: 100%;
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  font-size: 12px;
}
.hub-ec-totalseg-row select:disabled,
.hub-ec-totalseg-row input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.hub-ec-totalseg-modality {
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}
.hub-ec-totalseg-modality strong {
  color: hsl(var(--foreground));
  font-weight: 700;
}
.hub-ec-totalseg-hits {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 8.5rem;
  overflow: auto;
  border: 1px solid hsl(var(--input));
  border-radius: 5px;
  background: hsl(var(--muted) / 0.35);
}
.hub-ec-totalseg-hit {
  display: block;
  width: 100%;
  text-align: left;
  cursor: pointer;
  border: 0;
  border-bottom: 1px solid hsl(var(--input));
  background: transparent;
  color: hsl(var(--foreground));
  padding: 6px 8px;
  font: 12px/1.35 -apple-system, system-ui, sans-serif;
}
.hub-ec-totalseg-hit:last-child {
  border-bottom: 0;
}
.hub-ec-totalseg-hit:hover {
  background: hsl(var(--muted) / 0.65);
}
.hub-ec-totalseg-hit-class {
  font-weight: 600;
}
.hub-ec-totalseg-hit-task {
  color: hsl(var(--muted-foreground));
  font-size: 11px;
}
`;

/**
 * IRA / shared-dialog TotalSegmentator options: Modality, Find, Group, Task.
 */
function HubTotalSegPanel({
  modality: studyModality,
  task,
  onTaskChange,
  disabled = false,
}: HubTotalSegPanelProps) {
  const resolved = resolveTotalSegModality(studyModality);
  const tsModality = resolved.modality;
  const controlsDisabled = disabled || !tsModality;

  const [group, setGroup] = useState('total');
  const [findQuery, setFindQuery] = useState('');
  const [hits, setHits] = useState<TotalSegClassHit[]>([]);

  const groups = tsModality ? groupsForModality(tsModality) : [];
  const effectiveGroup = groups.includes(group)
    ? group
    : groups.includes('total')
      ? 'total'
      : groups[0] || '';
  const tasks = tsModality ? tasksInGroup(effectiveGroup, tsModality) : [];
  const showTaskRow = tasks.length > 1;
  const selectedTaskId = tasks.some(t => t.id === task)
    ? task
    : tasks[0]?.id || '';

  const modalityLabel = tsModality
    ? resolved.assumed
      ? `${tsModality} (assumed)`
      : tsModality
    : 'unsupported';

  useEffect(() => {
    setFindQuery('');
    setHits([]);
    if (!tsModality) {
      return;
    }
    const existing = getTotalSegTask(task);
    const keep =
      existing && existing.modality === tsModality
        ? existing.id
        : defaultTaskId(tsModality);
    const keepMeta = getTotalSegTask(keep);
    const nextGroup =
      keepMeta && keepMeta.modality === tsModality
        ? keepMeta.group
        : groupsForModality(tsModality).includes('total')
          ? 'total'
          : groupsForModality(tsModality)[0] || 'total';
    setGroup(nextGroup);
    if (keep !== task) {
      onTaskChange(keep);
    }
    // Reset when study modality changes; task/onTaskChange intentionally omitted.
  }, [tsModality]);

  useEffect(() => {
    if (!tsModality || !selectedTaskId || selectedTaskId === task) {
      return;
    }
    onTaskChange(selectedTaskId);
  }, [tsModality, selectedTaskId, task, onTaskChange]);

  const onFindInput = (value: string) => {
    setFindQuery(value);
    if (!tsModality) {
      setHits([]);
      return;
    }
    setHits(searchClasses(value, tsModality));
  };

  const pickHit = (hit: TotalSegClassHit) => {
    if (!tsModality || hit.task.modality !== tsModality) {
      return;
    }
    setGroup(hit.task.group);
    onTaskChange(hit.task.id);
    setFindQuery('');
    setHits([]);
  };

  return (
    <div className="hub-ec-totalseg-panel">
      <style>{PANEL_STYLES}</style>
      <div className="hub-ec-totalseg-row">
        <label>Modality</label>
        <span className="hub-ec-totalseg-modality">
          <strong>{modalityLabel}</strong>
          {resolved.reason ? ` — ${resolved.reason}` : ''}
        </span>
      </div>
      <div className="hub-ec-totalseg-row">
        <label htmlFor="ec-ts-find">Find</label>
        <input
          id="ec-ts-find"
          type="search"
          placeholder="Structure name (e.g. liver)"
          autoComplete="off"
          disabled={controlsDisabled}
          value={findQuery}
          onChange={event => onFindInput(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              setHits([]);
            }
          }}
        />
      </div>
      {hits.length ? (
        <div className="hub-ec-totalseg-hits" role="listbox">
          {hits.map(hit => (
            <button
              key={`${hit.task.id}:${hit.className}`}
              type="button"
              role="option"
              className="hub-ec-totalseg-hit"
              onClick={() => pickHit(hit)}
            >
              <div className="hub-ec-totalseg-hit-class">{hit.className}</div>
              <div className="hub-ec-totalseg-hit-task">
                {TOTAL_SEG_GROUP_LABELS[hit.task.group] || hit.task.group}
                {' · '}
                {taskOptionLabel(hit.task)} ({hit.task.id})
              </div>
            </button>
          ))}
        </div>
      ) : null}
      <div className="hub-ec-totalseg-row">
        <label htmlFor="ec-ts-group">Group</label>
        <select
          id="ec-ts-group"
          disabled={controlsDisabled || !groups.length}
          value={effectiveGroup}
          onChange={event => setGroup(event.target.value)}
        >
          {groups.map(g => (
            <option key={g} value={g}>
              {TOTAL_SEG_GROUP_LABELS[g] || g}
            </option>
          ))}
        </select>
      </div>
      {showTaskRow ? (
        <div className="hub-ec-totalseg-row">
          <label htmlFor="ec-ts-task">Task</label>
          <select
            id="ec-ts-task"
            disabled={controlsDisabled || !tasks.length}
            value={selectedTaskId}
            onChange={event => onTaskChange(event.target.value)}
          >
            {tasks.map(t => (
              <option key={t.id} value={t.id}>
                {taskOptionLabel(t)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

export default HubTotalSegPanel;
