import hubHeaderStatusCustomization from './customizations/hubHeaderStatusCustomization';

/** Wins over mode-seeded leftPanels (global > mode > default). */
const hubGlobalLeftPanelsCustomization = {
  leftPanels: {
    $set: ['@ohif/extension-hub.panelModule.seriesList'],
  },
};

export default function getCustomizationModule() {
  return [
    {
      name: 'default',
      value: hubHeaderStatusCustomization,
    },
    {
      name: 'global',
      value: hubGlobalLeftPanelsCustomization,
    },
  ];
}
