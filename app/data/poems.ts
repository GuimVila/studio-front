// The poems of the Poetry section, in the order they were published.
// To publish a poem, add it at the end with the next number.
// `stanzas` holds one array per stanza and one string per line.
// `date` (YYYY-MM) is optional and is shown beside the number.
export interface Poem {
  number: number;
  title: string;
  date?: string;
  stanzas: string[][];
}

export const poems: Poem[] = [
  {
    number: 1,
    title: "1 Gener 2026",
    stanzas: [
      [
        "L’aire és fred",
        "i festeja amb l’agonia de la vida.",
        "I tot s’atura i res no es mou,",
        "i, per un instant,",
        "invisible com un brot sota la volva blanca,",
        "s’hi conté un batec, cobert",
        "per la gebra i la rosada.",
      ],
    ],
  },
];
