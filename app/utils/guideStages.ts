// Approved (maqueta 53): the study guide in three stages, one per roadmap level.
// Each stage is a list of blocs (roadmap modules), alternating areas and keeping
// every prerequisite inside the same stage or an earlier one.
export const GUIDE_STAGES: string[][] = [
  [
    "Acústica i percepció",
    "Pitch i intervals",
    "Construcció d'acords",
    "Síntesi bàsica",
    "Àudio digital",
    "Escales i modes",
    "Flux de senyal",
    "Ritme i temps",
    "Cadena de captura",
    "Escolta crítica i workflow",
    "Comping i neteja",
    "Preproducció i visió",
    "Preparació i static mix",
  ],
  [
    "Expressió i anàlisi",
    "Funcions harmòniques",
    "Arranjament",
    "Tècniques i fase",
    "Edició temporal",
    "EQ",
    "Modulació i moviment",
    "Voice leading i arranjament",
    "MIDI i instruments",
    "Sala i acústica",
    "Edició tonal",
    "Dinàmica",
    "FX i resampling",
    "Espai i estèreo",
  ],
  [
    "Harmonia moderna aplicada",
    "Workflow i entregables",
    "Gestió de sessions",
    "Preparació per mescla",
    "Mixbus i traducció",
    "Foley i field recording",
    "Entregables i integració",
  ],
];

// the module's closing summary, and the premium pack that is not part of the guide
export const isSummaryTitle = (title: string) => /^Checklist i resum/i.test(title);
export const isPackTitle = (title: string) => /^Plantilla \/ pack premium/i.test(title);
