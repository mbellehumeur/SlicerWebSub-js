import { Types } from '@ohif/core';
import {
  HUB_HANDSHOVER_WINDOW_NAME,
  buildHandsHoverOpenUrl,
} from '@slicer-hub/client';
import HubService from './services/HubService';

const commandsModule = ({
  servicesManager,
}: Types.Extensions.ExtensionParams): Types.Extensions.CommandsModule => {
  const getHubService = () =>
    servicesManager.services.hubService as InstanceType<typeof HubService>;

  const actions = {
    hubPublishDicomSeries: async () => {
      return getHubService().publishDicomSendSeries();
    },
    hubPublishDicomStudy: async () => {
      return getHubService().publishDicomSendStudy();
    },
    hubOpenHandsHover: () => {
      const hubService = getHubService();
      const topic = hubService.getSessionConfig()?.topic?.trim() ?? '';
      const token = String(hubService.getConnectionState()?.token || '').trim();
      if (!topic && !token) {
        return false;
      }
      const href = buildHandsHoverOpenUrl({ topic, token });
      window.open(href, HUB_HANDSHOVER_WINDOW_NAME);
      return true;
    },
  };

  const definitions = {
    hubPublishDicomSeries: {
      commandFn: actions.hubPublishDicomSeries,
      storeContexts: [],
      options: {},
    },
    hubPublishDicomStudy: {
      commandFn: actions.hubPublishDicomStudy,
      storeContexts: [],
      options: {},
    },
    hubOpenHandsHover: {
      commandFn: actions.hubOpenHandsHover,
      storeContexts: [],
      options: {},
    },
  };

  return {
    actions,
    definitions,
    defaultContext: 'HUB',
  };
};

export default commandsModule;
