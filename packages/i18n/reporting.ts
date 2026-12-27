import type { AppLocale } from './storage';
import { resolveStoredLocale } from './storage';

/** Reporting app chrome (section titles, column headers, labels). */
export type ReportingChrome = {
  viewers: string;
  worklist: string;
  snapshots: string;
  volumes: string;
  segmentations: string;
  measurements: string;
  aiPredictionsAndComments: string;
  currentContext: string;
  none: string;
  close: string;
  closeContext: string;
  colNum: string;
  colThumb: string;
  colFilename: string;
  colTime: string;
  colName: string;
  colCrop: string;
  colBox: string;
  colShift: string;
  colPreset: string;
  colLabel: string;
  colSnomed: string;
  colVoxels: string;
  colSegment: string;
  colQuantity: string;
  colValue: string;
  colUnits: string;
  noReportSelected: string;
  noSnapshots: string;
  noSegmentations: string;
  noMeasurements: string;
  noAiResults: string;
  refreshFromImageDisplay: string;
  notConnectedToHub: string;
  worklistNoOpenStudy: string;
};

const en: ReportingChrome = {
  viewers: 'Image Displays:',
  worklist: 'Worklist',
  snapshots: 'Snapshots',
  volumes: 'Volumes',
  segmentations: 'Segmentations',
  measurements: 'Measurements',
  aiPredictionsAndComments: 'AI predictions and comments',
  currentContext: 'Current context:',
  none: 'none',
  close: 'Close',
  closeContext: 'Close current context',
  colNum: '#',
  colThumb: 'Thumb',
  colFilename: 'Filename',
  colTime: 'Time',
  colName: 'Name',
  colCrop: 'Crop',
  colBox: 'Box',
  colShift: 'Shift',
  colPreset: 'Preset',
  colLabel: 'Label',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxels',
  colSegment: 'Segment',
  colQuantity: 'Quantity',
  colValue: 'Value',
  colUnits: 'Units',
  noReportSelected: 'No report selected',
  noSnapshots: 'No snapshots',
  noSegmentations:
    'No segmentations',
  noMeasurements:
    'No measurements',
  noAiResults: 'No AI results',
  refreshFromImageDisplay: 'Refresh from Image Display',
  notConnectedToHub: 'Not connected',
  worklistNoOpenStudy: 'Worklist responded with no open study',
};

const de: ReportingChrome = {
  viewers: 'Viewer:',
  worklist: 'Worklist',
  snapshots: 'Snapshots',
  volumes: 'Volumina',
  segmentations: 'Segmentierungen',
  measurements: 'Messungen',
  aiPredictionsAndComments: 'KI-Vorhersagen und Kommentare',
  currentContext: 'Aktueller Kontext:',
  none: 'keiner',
  close: 'Schließen',
  closeContext: 'Aktuellen Kontext schließen',
  colNum: '#',
  colThumb: 'Vorschaubild',
  colFilename: 'Dateiname',
  colTime: 'Zeit',
  colName: 'Name',
  colCrop: 'Zuschneiden',
  colBox: 'Box',
  colShift: 'Verschiebung',
  colPreset: 'Voreinstellung',
  colLabel: 'Bezeichnung',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxel',
  colSegment: 'Segment',
  colQuantity: 'Größe',
  colValue: 'Wert',
  colUnits: 'Einheiten',
  noReportSelected: 'Kein Bericht ausgewählt',
  noSnapshots: 'Keine Snapshots',
  noSegmentations:
    'Keine Segmentierungen',
  noMeasurements:
    'Keine Messungen',
  noAiResults: 'Keine KI-Ergebnisse',
  refreshFromImageDisplay: 'Vom Image Display aktualisieren',
  notConnectedToHub: 'Nicht verbunden',
  worklistNoOpenStudy: 'Die Worklist meldete keine offene Studie',
};

const fr: ReportingChrome = {
  viewers: 'Visionneuses :',
  worklist: 'Worklist',
  snapshots: 'Instantanés',
  volumes: 'Volumes',
  segmentations: 'Segmentations',
  measurements: 'Mesures',
  aiPredictionsAndComments: 'Prédictions IA et commentaires',
  currentContext: 'Contexte actuel :',
  none: 'aucun',
  close: 'Fermer',
  closeContext: 'Fermer le contexte actuel',
  colNum: '#',
  colThumb: 'Vignette',
  colFilename: 'Fichier',
  colTime: 'Heure',
  colName: 'Nom',
  colCrop: 'Recadrage',
  colBox: 'Boîte',
  colShift: 'Décalage',
  colPreset: 'Préréglage',
  colLabel: 'Libellé',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxels',
  colSegment: 'Segment',
  colQuantity: 'Quantité',
  colValue: 'Valeur',
  colUnits: 'Unités',
  noReportSelected: 'Aucun rapport sélectionné',
  noSnapshots: 'Aucun instantané',
  noSegmentations:
    'Aucune segmentation',
  noMeasurements:
    'Aucune mesure',
  noAiResults: 'Aucun résultat IA',
  refreshFromImageDisplay: 'Actualiser depuis Image Display',
  notConnectedToHub: 'Non connecté',
  worklistNoOpenStudy: 'La liste de travail a répondu sans étude ouverte',
};

const es: ReportingChrome = {
  viewers: 'Visores:',
  worklist: 'Worklist',
  snapshots: 'Capturas',
  volumes: 'Volúmenes',
  segmentations: 'Segmentaciones',
  measurements: 'Mediciones',
  aiPredictionsAndComments: 'Predicciones de IA y comentarios',
  currentContext: 'Contexto actual:',
  none: 'ninguno',
  close: 'Cerrar',
  closeContext: 'Cerrar el contexto actual',
  colNum: '#',
  colThumb: 'Miniatura',
  colFilename: 'Archivo',
  colTime: 'Hora',
  colName: 'Nombre',
  colCrop: 'Recorte',
  colBox: 'Caja',
  colShift: 'Desplazamiento',
  colPreset: 'Preajuste',
  colLabel: 'Etiqueta',
  colSnomed: 'SNOMED',
  colVoxels: 'Vóxeles',
  colSegment: 'Segmento',
  colQuantity: 'Cantidad',
  colValue: 'Valor',
  colUnits: 'Unidades',
  noReportSelected: 'Ningún informe seleccionado',
  noSnapshots: 'No hay capturas',
  noSegmentations:
    'No hay segmentaciones',
  noMeasurements:
    'No hay mediciones',
  noAiResults: 'No hay resultados de IA',
  refreshFromImageDisplay: 'Actualizar desde Image Display',
  notConnectedToHub: 'Sin conexión',
  worklistNoOpenStudy:
    'La lista de trabajo respondió que no hay ningún estudio abierto',
};

const ca: ReportingChrome = {
  viewers: 'Visualitzadors:',
  worklist: 'Worklist',
  snapshots: 'Captures',
  volumes: 'Volums',
  segmentations: 'Segmentacions',
  measurements: 'Mesures',
  aiPredictionsAndComments: "Prediccions d'IA i comentaris",
  currentContext: 'Context actual:',
  none: 'cap',
  close: 'Tancar',
  closeContext: 'Tancar el context actual',
  colNum: '#',
  colThumb: 'Miniatura',
  colFilename: 'Fitxer',
  colTime: 'Hora',
  colName: 'Nom',
  colCrop: 'Retall',
  colBox: 'Caixa',
  colShift: 'Desplaçament',
  colPreset: 'Predefinit',
  colLabel: 'Etiqueta',
  colSnomed: 'SNOMED',
  colVoxels: 'Vòxels',
  colSegment: 'Segment',
  colQuantity: 'Quantitat',
  colValue: 'Valor',
  colUnits: 'Unitats',
  noReportSelected: 'Cap informe seleccionat',
  noSnapshots: 'No hi ha captures',
  noSegmentations:
    'No hi ha segmentacions',
  noMeasurements:
    'No hi ha mesures',
  noAiResults: 'No hi ha resultats d’IA',
  refreshFromImageDisplay: 'Actualitzar des d’Image Display',
  notConnectedToHub: 'No connectat',
  worklistNoOpenStudy: 'La llista de treball ha respost sense estudi obert',
};

const it: ReportingChrome = {
  viewers: 'Viewer:',
  worklist: 'Worklist',
  snapshots: 'Istantanee',
  volumes: 'Volumi',
  segmentations: 'Segmentazioni',
  measurements: 'Misurazioni',
  aiPredictionsAndComments: 'Previsioni IA e commenti',
  currentContext: 'Contesto attuale:',
  none: 'nessuno',
  close: 'Chiudi',
  closeContext: 'Chiudi il contesto attuale',
  colNum: '#',
  colThumb: 'Anteprima',
  colFilename: 'Nome file',
  colTime: 'Ora',
  colName: 'Nome',
  colCrop: 'Ritaglio',
  colBox: 'Box',
  colShift: 'Spostamento',
  colPreset: 'Predefinito',
  colLabel: 'Etichetta',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxel',
  colSegment: 'Segmento',
  colQuantity: 'Quantità',
  colValue: 'Valore',
  colUnits: 'Unità',
  noReportSelected: 'Nessun referto selezionato',
  noSnapshots: 'Nessuna istantanea',
  noSegmentations:
    'Nessuna segmentazione',
  noMeasurements:
    'Nessuna misurazione',
  noAiResults: 'Nessun risultato IA',
  refreshFromImageDisplay: 'Aggiorna da Image Display',
  notConnectedToHub: 'Non connesso',
  worklistNoOpenStudy: 'La worklist ha risposto senza nessuno studio aperto',
};

const pt: ReportingChrome = {
  viewers: 'Visualizadores:',
  worklist: 'Worklist',
  snapshots: 'Instantâneos',
  volumes: 'Volumes',
  segmentations: 'Segmentações',
  measurements: 'Medições',
  aiPredictionsAndComments: 'Previsões de IA e comentários',
  currentContext: 'Contexto atual:',
  none: 'nenhum',
  close: 'Fechar',
  closeContext: 'Fechar o contexto atual',
  colNum: '#',
  colThumb: 'Miniatura',
  colFilename: 'Ficheiro',
  colTime: 'Hora',
  colName: 'Nome',
  colCrop: 'Recorte',
  colBox: 'Caixa',
  colShift: 'Deslocamento',
  colPreset: 'Predefinição',
  colLabel: 'Etiqueta',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxels',
  colSegment: 'Segmento',
  colQuantity: 'Quantidade',
  colValue: 'Valor',
  colUnits: 'Unidades',
  noReportSelected: 'Nenhum relatório selecionado',
  noSnapshots: 'Sem instantâneos',
  noSegmentations:
    'Sem segmentações',
  noMeasurements:
    'Sem medições',
  noAiResults: 'Sem resultados de IA',
  refreshFromImageDisplay: 'Atualizar a partir do Image Display',
  notConnectedToHub: 'Sem ligação',
  worklistNoOpenStudy: 'A worklist respondeu sem nenhum estudo aberto',
};

const ko: ReportingChrome = {
  viewers: '뷰어:',
  worklist: 'Worklist',
  snapshots: '스냅샷',
  volumes: '볼륨',
  segmentations: '세그멘테이션',
  measurements: '측정',
  aiPredictionsAndComments: 'AI 예측 및 코멘트',
  currentContext: '현재 컨텍스트:',
  none: '없음',
  close: '닫기',
  closeContext: '현재 컨텍스트 닫기',
  colNum: '#',
  colThumb: '미리보기',
  colFilename: '파일 이름',
  colTime: '시간',
  colName: '이름',
  colCrop: '자르기',
  colBox: '박스',
  colShift: '시프트',
  colPreset: '프리셋',
  colLabel: '레이블',
  colSnomed: 'SNOMED',
  colVoxels: '복셀',
  colSegment: '세그먼트',
  colQuantity: '수량',
  colValue: '값',
  colUnits: '단위',
  noReportSelected: '선택한 보고서 없음',
  noSnapshots: '스냅샷 없음',
  noSegmentations:
    '세그멘테이션 없음',
  noMeasurements:
    '측정 없음',
  noAiResults: 'AI 결과 없음',
  refreshFromImageDisplay: 'Image Display에서 새로고침',
  notConnectedToHub: '연결되지 않음',
  worklistNoOpenStudy: '워크리스트가 열린 검사 없이 응답했습니다',
};

const pl: ReportingChrome = {
  viewers: 'Przeglądarki:',
  worklist: 'Worklist',
  snapshots: 'Migawki',
  volumes: 'Wolumeny',
  segmentations: 'Segmentacje',
  measurements: 'Pomiary',
  aiPredictionsAndComments: 'Predykcje AI i komentarze',
  currentContext: 'Bieżący kontekst:',
  none: 'brak',
  close: 'Zamknij',
  closeContext: 'Zamknij bieżący kontekst',
  colNum: '#',
  colThumb: 'Miniatura',
  colFilename: 'Nazwa pliku',
  colTime: 'Czas',
  colName: 'Nazwa',
  colCrop: 'Przycięcie',
  colBox: 'Box',
  colShift: 'Przesunięcie',
  colPreset: 'Preset',
  colLabel: 'Etykieta',
  colSnomed: 'SNOMED',
  colVoxels: 'Woksele',
  colSegment: 'Segment',
  colQuantity: 'Wielkość',
  colValue: 'Wartość',
  colUnits: 'Jednostki',
  noReportSelected: 'Nie wybrano raportu',
  noSnapshots: 'Brak migawek',
  noSegmentations:
    'Brak segmentacji',
  noMeasurements:
    'Brak pomiarów',
  noAiResults: 'Brak wyników AI',
  refreshFromImageDisplay: 'Odśwież z Image Display',
  notConnectedToHub: 'Brak połączenia',
  worklistNoOpenStudy: 'Worklist odpowiedziała bez otwartego badania',
};

const uk: ReportingChrome = {
  viewers: 'Переглядачі:',
  worklist: 'Worklist',
  snapshots: 'Знімки',
  volumes: 'Об’єми',
  segmentations: 'Сегментації',
  measurements: 'Вимірювання',
  aiPredictionsAndComments: 'Прогнози ШІ та коментарі',
  currentContext: 'Поточний контекст:',
  none: 'немає',
  close: 'Закрити',
  closeContext: 'Закрити поточний контекст',
  colNum: '#',
  colThumb: 'Мініатюра',
  colFilename: 'Ім’я файлу',
  colTime: 'Час',
  colName: 'Назва',
  colCrop: 'Обрізання',
  colBox: 'Box',
  colShift: 'Зсув',
  colPreset: 'Предустановка',
  colLabel: 'Мітка',
  colSnomed: 'SNOMED',
  colVoxels: 'Вокселі',
  colSegment: 'Сегмент',
  colQuantity: 'Величина',
  colValue: 'Значення',
  colUnits: 'Одиниці',
  noReportSelected: 'Звіт не вибрано',
  noSnapshots: 'Немає знімків',
  noSegmentations:
    'Немає сегментацій',
  noMeasurements:
    'Немає вимірювань',
  noAiResults: 'Немає результатів ШІ',
  refreshFromImageDisplay: 'Оновити з Image Display',
  notConnectedToHub: 'Немає з’єднання',
  worklistNoOpenStudy: 'Робочий список відповів без відкритого дослідження',
};

const cs: ReportingChrome = {
  viewers: 'Prohlížeče:',
  worklist: 'Worklist',
  snapshots: 'Snímky',
  volumes: 'Volumeny',
  segmentations: 'Segmentace',
  measurements: 'Měření',
  aiPredictionsAndComments: 'AI predikce a komentáře',
  currentContext: 'Aktuální kontext:',
  none: 'žádný',
  close: 'Zavřít',
  closeContext: 'Zavřít aktuální kontext',
  colNum: '#',
  colThumb: 'Náhled',
  colFilename: 'Název souboru',
  colTime: 'Čas',
  colName: 'Název',
  colCrop: 'Ořez',
  colBox: 'Box',
  colShift: 'Posun',
  colPreset: 'Předvolba',
  colLabel: 'Štítek',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxely',
  colSegment: 'Segment',
  colQuantity: 'Veličina',
  colValue: 'Hodnota',
  colUnits: 'Jednotky',
  noReportSelected: 'Není vybrána žádná zpráva',
  noSnapshots: 'Žádné snímky',
  noSegmentations:
    'Žádné segmentace',
  noMeasurements:
    'Žádná měření',
  noAiResults: 'Žádné výsledky AI',
  refreshFromImageDisplay: 'Obnovit z Image Display',
  notConnectedToHub: 'Nepřipojeno',
  worklistNoOpenStudy: 'Worklist odpověděla bez otevřené studie',
};

const nl: ReportingChrome = {
  viewers: 'Viewers:',
  worklist: 'Worklist',
  snapshots: 'Snapshots',
  volumes: 'Volumes',
  segmentations: 'Segmentaties',
  measurements: 'Metingen',
  aiPredictionsAndComments: 'AI-voorspellingen en opmerkingen',
  currentContext: 'Huidige context:',
  none: 'geen',
  close: 'Sluiten',
  closeContext: 'Huidige context sluiten',
  colNum: '#',
  colThumb: 'Miniatuur',
  colFilename: 'Bestandsnaam',
  colTime: 'Tijd',
  colName: 'Naam',
  colCrop: 'Bijsnijden',
  colBox: 'Box',
  colShift: 'Verschuiving',
  colPreset: 'Voorinstelling',
  colLabel: 'Label',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxels',
  colSegment: 'Segment',
  colQuantity: 'Grootheid',
  colValue: 'Waarde',
  colUnits: 'Eenheden',
  noReportSelected: 'Geen rapport geselecteerd',
  noSnapshots: 'Geen snapshots',
  noSegmentations:
    'Geen segmentaties',
  noMeasurements:
    'Geen metingen',
  noAiResults: 'Geen AI-resultaten',
  refreshFromImageDisplay: 'Vernieuwen vanaf Image Display',
  notConnectedToHub: 'Niet verbonden',
  worklistNoOpenStudy: 'Worklist antwoordde zonder open studie',
};

const el: ReportingChrome = {
  viewers: 'Προβολείς:',
  worklist: 'Worklist',
  snapshots: 'Στιγμιότυπα',
  volumes: 'Όγκοι',
  segmentations: 'Τμηματοποιήσεις',
  measurements: 'Μετρήσεις',
  aiPredictionsAndComments: 'Προβλέψεις AI και σχόλια',
  currentContext: 'Τρέχον πλαίσιο:',
  none: 'κανένα',
  close: 'Κλείσιμο',
  closeContext: 'Κλείσιμο τρέχοντος πλαισίου',
  colNum: '#',
  colThumb: 'Μικρογραφία',
  colFilename: 'Όνομα αρχείου',
  colTime: 'Ώρα',
  colName: 'Όνομα',
  colCrop: 'Περικοπή',
  colBox: 'Box',
  colShift: 'Μετατόπιση',
  colPreset: 'Προεπιλογή',
  colLabel: 'Ετικέτα',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxel',
  colSegment: 'Τμήμα',
  colQuantity: 'Ποσότητα',
  colValue: 'Τιμή',
  colUnits: 'Μονάδες',
  noReportSelected: 'Δεν επιλέχθηκε αναφορά',
  noSnapshots: 'Χωρίς στιγμιότυπα',
  noSegmentations:
    'Χωρίς τμηματοποιήσεις',
  noMeasurements:
    'Δεν υπάρχουν μετρήσεις',
  noAiResults: 'Δεν υπάρχουν αποτελέσματα AI',
  refreshFromImageDisplay: 'Ανανέωση από Image Display',
  notConnectedToHub: 'Χωρίς σύνδεση',
  worklistNoOpenStudy: 'Η λίστα εργασίας απάντησε χωρίς ανοιχτή μελέτη',
};

const lv: ReportingChrome = {
  viewers: 'Skatītāji:',
  worklist: 'Worklist',
  snapshots: 'Momentuzņēmumi',
  volumes: 'Tilpumi',
  segmentations: 'Segmentācijas',
  measurements: 'Mērījumi',
  aiPredictionsAndComments: 'AI prognozes un komentāri',
  currentContext: 'Pašreizējais konteksts:',
  none: 'nav',
  close: 'Aizvērt',
  closeContext: 'Aizvērt pašreizējo kontekstu',
  colNum: '#',
  colThumb: 'Sīktēls',
  colFilename: 'Faila nosaukums',
  colTime: 'Laiks',
  colName: 'Nosaukums',
  colCrop: 'Apgriešana',
  colBox: 'Box',
  colShift: 'Nobīde',
  colPreset: 'Priekšiestatījums',
  colLabel: 'Etiķete',
  colSnomed: 'SNOMED',
  colVoxels: 'Vokseļi',
  colSegment: 'Segments',
  colQuantity: 'Lielums',
  colValue: 'Vērtība',
  colUnits: 'Vienības',
  noReportSelected: 'Nav atlasīts ziņojums',
  noSnapshots: 'Nav momentuzņēmumu',
  noSegmentations:
    'Nav segmentāciju',
  noMeasurements:
    'Nav mērījumu',
  noAiResults: 'Nav AI rezultātu',
  refreshFromImageDisplay: 'Atsvaidzināt no Image Display',
  notConnectedToHub: 'Nav savienojuma',
  worklistNoOpenStudy: 'Darba saraksts atbildēja bez atvērta pētījuma',
};

const hu: ReportingChrome = {
  viewers: 'Megjelenítők:',
  worklist: 'Worklist',
  snapshots: 'Pillanatképek',
  volumes: 'Térfogatok',
  segmentations: 'Szegmentációk',
  measurements: 'Mérések',
  aiPredictionsAndComments: 'AI-előrejelzések és megjegyzések',
  currentContext: 'Aktuális kontextus:',
  none: 'nincs',
  close: 'Bezárás',
  closeContext: 'Aktuális kontextus bezárása',
  colNum: '#',
  colThumb: 'Miniatűr',
  colFilename: 'Fájlnév',
  colTime: 'Idő',
  colName: 'Név',
  colCrop: 'Vágás',
  colBox: 'Box',
  colShift: 'Eltolás',
  colPreset: 'Előbeállítás',
  colLabel: 'Címke',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxelek',
  colSegment: 'Szegmens',
  colQuantity: 'Mennyiség',
  colValue: 'Érték',
  colUnits: 'Egységek',
  noReportSelected: 'Nincs kiválasztott jelentés',
  noSnapshots: 'Nincs pillanatkép',
  noSegmentations:
    'Nincs szegmentáció',
  noMeasurements:
    'Nincs mérés',
  noAiResults: 'Nincs AI-eredmény',
  refreshFromImageDisplay: 'Frissítés az Image Display-ről',
  notConnectedToHub: 'Nincs kapcsolat',
  worklistNoOpenStudy: 'A munkalista nyitott vizsgálat nélkül válaszolt',
};

const lt: ReportingChrome = {
  viewers: 'Peržiūros priemonės:',
  worklist: 'Worklist',
  snapshots: 'Momentinės nuotraukos',
  volumes: 'Tūriai',
  segmentations: 'Segmentacijos',
  measurements: 'Matavimai',
  aiPredictionsAndComments: 'DI prognozės ir komentarai',
  currentContext: 'Dabartinis kontekstas:',
  none: 'nėra',
  close: 'Uždaryti',
  closeContext: 'Uždaryti dabartinį kontekstą',
  colNum: '#',
  colThumb: 'Miniatiūra',
  colFilename: 'Failo pavadinimas',
  colTime: 'Laikas',
  colName: 'Pavadinimas',
  colCrop: 'Apkirpimas',
  colBox: 'Box',
  colShift: 'Poslinkis',
  colPreset: 'Išankstinė nuostata',
  colLabel: 'Etiketė',
  colSnomed: 'SNOMED',
  colVoxels: 'Vokseliai',
  colSegment: 'Segmentas',
  colQuantity: 'Dydis',
  colValue: 'Reikšmė',
  colUnits: 'Vienetai',
  noReportSelected: 'Nepasirinkta ataskaita',
  noSnapshots: 'Nėra momentinių nuotraukų',
  noSegmentations:
    'Nėra segmentacijų',
  noMeasurements:
    'Nėra matavimų',
  noAiResults: 'Nėra DI rezultatų',
  refreshFromImageDisplay: 'Atnaujinti iš Image Display',
  notConnectedToHub: 'Nėra ryšio',
  worklistNoOpenStudy: 'Darbų sąrašas atsakė be atviro tyrimo',
};

const ro: ReportingChrome = {
  viewers: 'Vizualizatoare:',
  worklist: 'Worklist',
  snapshots: 'Capturi',
  volumes: 'Volume',
  segmentations: 'Segmentări',
  measurements: 'Măsurători',
  aiPredictionsAndComments: 'Predicții AI și comentarii',
  currentContext: 'Context actual:',
  none: 'niciunul',
  close: 'Închide',
  closeContext: 'Închide contextul actual',
  colNum: '#',
  colThumb: 'Miniatură',
  colFilename: 'Nume fișier',
  colTime: 'Oră',
  colName: 'Nume',
  colCrop: 'Decupare',
  colBox: 'Box',
  colShift: 'Deplasare',
  colPreset: 'Presetare',
  colLabel: 'Etichetă',
  colSnomed: 'SNOMED',
  colVoxels: 'Voxel',
  colSegment: 'Segment',
  colQuantity: 'Cantitate',
  colValue: 'Valoare',
  colUnits: 'Unități',
  noReportSelected: 'Niciun raport selectat',
  noSnapshots: 'Nicio captură',
  noSegmentations:
    'Nicio segmentare',
  noMeasurements:
    'Nu există măsurători',
  noAiResults: 'Niciun rezultat AI',
  refreshFromImageDisplay: 'Reîmprospătează din Image Display',
  notConnectedToHub: 'Neconectat',
  worklistNoOpenStudy: 'Lista de lucru a răspuns fără studiu deschis',
};

const noRp: ReportingChrome = {
  viewers: 'Visningsprogrammer:',
  worklist: 'Worklist',
  snapshots: 'Øyeblikksbilder',
  volumes: 'Volumer',
  segmentations: 'Segmenteringer',
  measurements: 'Målinger',
  aiPredictionsAndComments: 'AI-prediksjoner og kommentarer',
  currentContext: 'Gjeldende kontekst:',
  none: 'ingen',
  close: 'Lukk',
  closeContext: 'Lukk gjeldende kontekst',
  colNum: '#',
  colThumb: 'Miniatyr',
  colFilename: 'Filnavn',
  colTime: 'Tid',
  colName: 'Navn',
  colCrop: 'Beskjæring',
  colBox: 'Box',
  colShift: 'Forskyvning',
  colPreset: 'Forhåndsinnstilling',
  colLabel: 'Etikett',
  colSnomed: 'SNOMED',
  colVoxels: 'Voksler',
  colSegment: 'Segment',
  colQuantity: 'Størrelse',
  colValue: 'Verdi',
  colUnits: 'Enheter',
  noReportSelected: 'Ingen rapport valgt',
  noSnapshots: 'Ingen øyeblikksbilder',
  noSegmentations:
    'Ingen segmenteringer',
  noMeasurements:
    'Ingen målinger',
  noAiResults: 'Ingen AI-resultater',
  refreshFromImageDisplay: 'Oppdater fra Image Display',
  notConnectedToHub: 'Ikke tilkoblet',
  worklistNoOpenStudy: 'Worklisten svarte uten åpen studie',
};

const ar: ReportingChrome = {
  viewers: 'العارضات:',
  worklist: 'Worklist',
  snapshots: 'لقطات',
  volumes: 'الحجمات',
  segmentations: 'التجزئات',
  measurements: 'القياسات',
  aiPredictionsAndComments: 'تنبؤات الذكاء الاصطناعي والتعليقات',
  currentContext: 'السياق الحالي:',
  none: 'لا شيء',
  close: 'إغلاق',
  closeContext: 'إغلاق السياق الحالي',
  colNum: '#',
  colThumb: 'مصغّر',
  colFilename: 'اسم الملف',
  colTime: 'الوقت',
  colName: 'الاسم',
  colCrop: 'قص',
  colBox: 'مربع',
  colShift: 'إزاحة',
  colPreset: 'إعداد مسبق',
  colLabel: 'التسمية',
  colSnomed: 'SNOMED',
  colVoxels: 'فوكسلات',
  colSegment: 'مقطع',
  colQuantity: 'الكمية',
  colValue: 'القيمة',
  colUnits: 'الوحدات',
  noReportSelected: 'لم يتم اختيار تقرير',
  noSnapshots: 'لا لقطات',
  noSegmentations:
    'لا تجزئات',
  noMeasurements:
    'لا قياسات',
  noAiResults: 'لا نتائج للذكاء الاصطناعي',
  refreshFromImageDisplay: 'تحديث من Image Display',
  notConnectedToHub: 'غير متصل',
  worklistNoOpenStudy: 'استجابت قائمة العمل بدون دراسة مفتوحة',
};

export const REPORTING_BY_LOCALE: Record<AppLocale, ReportingChrome> = {
  en,
  ar,
  fr,
  es,
  ca,
  de,
  it,
  pt,
  ko,
  pl,
  uk,
  cs,
  nl,
  el,
  lv,
  hu,
  lt,
  ro,
  no: noRp,
};

export function reportingChromeFor(locale?: AppLocale): ReportingChrome {
  const code = locale || resolveStoredLocale();
  return { ...REPORTING_BY_LOCALE[code] };
}

/** Apply [data-i18n-rp="key"] text/title/aria from ReportingChrome. */
export function applyReportingChrome(
  root: ParentNode = document,
  locale?: AppLocale
): void {
  const h = reportingChromeFor(locale);
  root.querySelectorAll<HTMLElement>('[data-i18n-rp]').forEach((el) => {
    const key = el.getAttribute('data-i18n-rp') as keyof ReportingChrome | null;
    if (!key || !(key in h)) return;
    el.textContent = h[key];
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-rp-title]').forEach((el) => {
    const key = el.getAttribute(
      'data-i18n-rp-title'
    ) as keyof ReportingChrome | null;
    if (!key || !(key in h)) return;
    el.title = h[key];
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-rp-aria]').forEach((el) => {
    const key = el.getAttribute(
      'data-i18n-rp-aria'
    ) as keyof ReportingChrome | null;
    if (!key || !(key in h)) return;
    el.setAttribute('aria-label', h[key]);
  });
}
