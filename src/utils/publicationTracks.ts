export type PublicationTrackId = 'theology_metaphysics' | 'open_rd_lab';

export interface PublicationTrackMeta {
  id: PublicationTrackId;
  code: string;
  labelTr: string;
  labelEn: string;
  shortTr: string;
  shortEn: string;
  scopeNoteTr: string;
  scopeNoteEn: string;
}

export const PUBLICATION_TRACKS: Record<PublicationTrackId, PublicationTrackMeta> = {
  theology_metaphysics: {
    id: 'theology_metaphysics',
    code: 'ŞERİT A · DİN FELSEFESİ & METAFİZİK',
    labelTr: 'Kişisel Din Felsefesi ve Metafizik Denemeleri',
    labelEn: 'Personal Philosophy of Religion & Metaphysics Essays',
    shortTr: 'Din Felsefesi & Metafizik',
    shortEn: 'Philosophy of Religion & Metaphysics',
    scopeNoteTr:
      'Bu şeritteki metinler kişisel din felsefesi, kelam ve metafizik denemeleridir; ampirik doğa bilimi teorisi veya hakemli fizik iddiası olarak konumlandırılmaz. Yalnızca metin içinde doğrudan tartışılan kaynaklar anılır.',
    scopeNoteEn:
      'Texts in this track are personal essays in philosophy of religion and metaphysics; they are clearly separated from empirical natural-science claims and include only manually discussed in-text references.',
  },
  open_rd_lab: {
    id: 'open_rd_lab',
    code: 'ŞERİT B · AÇIK KAYNAK AR-GE',
    labelTr: 'Açık Kaynak Bilişsel Dijital İkiz ve Simülasyon Ar-Ge Laboratuvarı',
    labelEn: 'Open-Source Cognitive Digital Twin & Simulation R&D Lab',
    shortTr: 'Açık Kaynak Ar-Ge & Simülasyon',
    shortEn: 'Open-Source R&D & Simulation Lab',
    scopeNoteTr:
      'SciPhi-Clone Faz 1 (LightRAG + Neo4j + Inspect AI + Butlin 14-gösterge raporu), HOLO-KAPU v1.0 taslağı ve tekrarlanabilir açık kaynak simülasyon çalışmaları. NV-QPU/OpenQASM katmanı klasik örneklemeye karşı ablasyon eklentisi olarak test edilir.',
    scopeNoteEn:
      'SciPhi-Clone Phase 1 (LightRAG + Neo4j + Inspect AI + Butlin 14-indicator report), HOLO-KAPU v1.0 draft, and reproducible open-source simulations. NV-QPU/OpenQASM is positioned strictly as an experimental ablation plugin benchmarked against classical sampling.',
  },
};

export function classifyArticlePublicationTrack(input: {
  title?: string;
  abstract?: string;
  category?: string;
  simulationType?: string;
  tags?: string[];
  editorialTrack?: string;
}): PublicationTrackId {
  if (input.editorialTrack === 'technical-simulation') {
    return 'open_rd_lab';
  }
  const combined = [
    input.title || '',
    input.abstract || '',
    input.category || '',
    ...(input.tags || []),
  ]
    .join(' ')
    .toLowerCase();

  const isTheologyOrMetaphysics =
    /(allah|tanrı|tanri|yaratıcı|yaratici|creator|divine|ilah[iî]|peygamber|prophet|elest|kader|destiny|tövbe|tovbe|repentance|kur['’]?an|quran|din felsefesi|kelam|kalam|metafizik|metaphysics|ruh\b|soul\b|ahiret|afterlife|garaudy|ibn arabi|gazali|iman\b|faith\b|ibadet|namaz|dua\b|prayer|creation\b|yaratılış|yaratilis)/i.test(
      combined
    );

  if (isTheologyOrMetaphysics) {
    return 'theology_metaphysics';
  }

  const isEngineeringOrScienceRd =
    input.simulationType === 'software' ||
    /(sciphi-clone|holo-kapu|openqasm|neo4j|lightrag|qpu|quantum circuit|eeg-bci|inspect ai|butlin|simülasyon|simulation|algorithm|algoritma|higgs|ads\/cft|landauer|qec|surface code|yazılım|software|hardware|donanım|kuantum|quantum|entropi|entropy|holografik|holographic|yapay zeka|artificial intelligence|llm)/i.test(
      combined
    );

  if (
    isEngineeringOrScienceRd ||
    input.simulationType === 'quantum' ||
    input.simulationType === 'higgs' ||
    input.simulationType === 'holographic'
  ) {
    return 'open_rd_lab';
  }

  return 'theology_metaphysics';
}
