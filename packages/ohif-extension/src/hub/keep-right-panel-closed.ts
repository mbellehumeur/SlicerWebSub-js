/**
 * Hub layout starts with the right panel closed. OHIF segmentation mode still
 * calls activatePanel(..., true) when the first SEG hydrates, which force-opens
 * that panel. Downgrade those force-opens unless FleXray (or another hub
 * caller) explicitly allows them.
 */

type PanelServiceLike = {
  activatePanel: (panelId: string, forceActive?: boolean) => void;
};

let allowRightPanelForceOpen = false;
let wrappedPanelService: PanelServiceLike | null = null;
let originalActivatePanel: PanelServiceLike['activatePanel'] | null = null;

export function allowRightPanelForceOpenDuring(run: () => void): void {
  const previous = allowRightPanelForceOpen;
  allowRightPanelForceOpen = true;
  try {
    run();
  } finally {
    allowRightPanelForceOpen = previous;
  }
}

export function wrapPanelServiceKeepRightPanelClosed(
  panelService: PanelServiceLike | null | undefined
): void {
  if (!panelService?.activatePanel || wrappedPanelService === panelService) {
    return;
  }

  originalActivatePanel = panelService.activatePanel.bind(panelService);
  wrappedPanelService = panelService;
  panelService.activatePanel = (panelId: string, forceActive = false) => {
    const nextForceActive = forceActive && allowRightPanelForceOpen;
    originalActivatePanel?.(panelId, nextForceActive);
  };
}

export function unwrapPanelServiceKeepRightPanelClosed(): void {
  if (wrappedPanelService && originalActivatePanel) {
    wrappedPanelService.activatePanel = originalActivatePanel;
  }
  wrappedPanelService = null;
  originalActivatePanel = null;
  allowRightPanelForceOpen = false;
}
