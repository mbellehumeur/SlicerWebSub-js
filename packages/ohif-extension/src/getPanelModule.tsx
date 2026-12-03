import React from 'react';
import i18n from 'i18next';
import HubSeriesListPanel from './panels/HubSeriesListPanel';

function getPanelModule() {
  return [
    {
      name: 'seriesList',
      iconName: 'tab-studies',
      iconLabel: 'Studies',
      label: i18n.t('SidePanel:Studies'),
      component: (props: Record<string, unknown>) => (
        <HubSeriesListPanel {...props} />
      ),
    },
  ];
}

export default getPanelModule;
