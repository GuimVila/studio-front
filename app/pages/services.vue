<template>
  <div>
    <header class="page-header container">
      <h1 class="page-header__title">{{ t("services.title") }}</h1>
      <p class="page-header__lead">{{ t("services.subtitle") }}</p>
      <nav class="jump" :aria-label="t('services.jumpLabel')">
        <a
          v-for="section in sections"
          :key="section.id"
          class="link link--standalone"
          :href="`#${section.id}`"
        >
          {{ t(`services.sections.${section.key}`) }}
        </a>
      </nav>
    </header>

    <!-- Maqueta aprovada (02-serveis-v2): una sola graella per a tota la pàgina.
         Columna 1: el nom de la família (a Mescla, també les etiquetes de fila).
         Columnes 2-4: les opcions, amb la destacada al mig. Subgrid alinea noms, preus, llistes i botons. -->
    <div class="container">
      <section
        v-for="section in sections"
        :id="section.id"
        :key="section.id"
        class="fam"
        :class="{ 'fam--compare': section.compare }"
        :aria-labelledby="`${section.id}-title`"
      >
        <h2 :id="`${section.id}-title`" class="fam__title">
          {{ t(`services.sections.${section.key}`) }}
        </h2>

        <template v-if="section.compare">
          <span
            v-for="(row, r) in compareRows"
            :key="row.key"
            class="fam__row-label"
            :style="{ gridRow: r + 2 }"
            aria-hidden="true"
          >
            {{ row.label }}
          </span>
        </template>

        <article
          v-for="(pack, i) in section.packages"
          :key="`${section.id}-${i}`"
          class="option"
          :class="{
            'option--featured': pack.featured,
            'option--compare': section.compare,
          }"
          :style="{ gridColumn: (i % 3) + 2 }"
        >
          <div class="option__head">
            <span v-if="pack.badge" class="option__badge">{{ pack.badge }}</span>
            <h3 class="option__title">{{ pack.title }}</h3>
            <p class="rate-price">
              <span class="rate-price__amount">{{ formatPrice(pack.price) }}</span>
              <span v-if="pack.unit.trim()" class="rate-price__unit">{{ pack.unit }}</span>
            </p>
          </div>

          <template v-if="section.compare">
            <p
              v-for="(row, r) in compareRows"
              :key="row.key"
              class="option__value"
            >
              <span class="option__value-label">{{ row.label }}<span class="visually-hidden">: </span></span>
              <span>{{ compareValue(pack, i, r) }}</span>
            </p>
          </template>
          <ul v-else class="option__list" role="list">
            <li v-for="(feature, f) in pack.features" :key="f">{{ feature }}</li>
          </ul>

          <div class="option__action">
            <LocaleLink
              :to="pack.link"
              class="button"
              :class="pack.featured ? 'button--primary' : 'button--outline'"
            >
              {{ pack.button }}
            </LocaleLink>
          </div>
        </article>

        <div v-if="section.compare" class="fam__extra">
          <div class="discounts">
            <h3 class="discounts__title">{{ t("services.volumeDiscounts.title") }}</h3>
            <ul class="discounts__list" role="list">
              <li v-for="(line, idx) in volumeLines" :key="idx">{{ line }}</li>
            </ul>
            <LocaleLink to="/contact" class="link link--standalone">
              {{ t("services.volumeDiscounts.cta") }}
            </LocaleLink>
          </div>
          <p class="vat">{{ t("services.vatNote") }}</p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
const { t, tm, rt } = useI18n();

const volumeLines = computed(() => {
  const raw = tm("services.volumeDiscounts.lines");
  return Array.isArray(raw) ? raw.map((x) => rt(x)) : [];
});

function toText(v) {
  if (v == null) return "";
  return typeof v === "string" ? v : rt(v);
}

function normalizePackages(list) {
  return (Array.isArray(list) ? list : []).map((p) => ({
    title: toText(p?.title),
    price: toText(p?.price),
    unit: toText(p?.unit),
    button: toText(p?.button),
    badge: p?.badge ? toText(p.badge) : "",
    features: Array.isArray(p?.features) ? p.features.map(toText) : [],
    link: p?.link ? toText(p.link) : "/contact",
    featured: Boolean(p?.featured),
  }));
}

// "75€" → "75 €": espai fi abans del símbol, com a la maqueta
function formatPrice(price) {
  return price.replace(/\s*€/, " €");
}

// Mescla: quina característica de cada paquet va a cada fila (null = no inclòs).
// L'ordre és el de les característiques de main, igual en els tres idiomes.
const COMPARE_MAP = [
  ["process", [0, 0, 0]],
  ["tracks", [1, 1, 1]],
  ["automation", [2, 2, 2]],
  ["revisions", [3, 3, 3]],
  ["deliverables", [null, 4, null]],
  ["turnaround", [4, 5, 4]],
];

const compareRows = computed(() =>
  COMPARE_MAP.map(([key]) => ({ key, label: t(`services.compareRows.${key}`) })),
);

function compareValue(pack, packIndex, rowIndex) {
  const featureIndex = COMPARE_MAP[rowIndex][1][packIndex];
  return featureIndex == null ? "—" : pack.features[featureIndex] ?? "—";
}

// Els id són fixos (en català) perquè els enllaços #ancoratge funcionin en tots els idiomes
const sections = computed(() => [
  { id: "mescla", key: "mixing", compare: true, packages: normalizePackages(tm("services.packages.mixing")) },
  { id: "gravacio", key: "tracking", packages: normalizePackages(tm("services.packages.tracking")) },
  { id: "produccio", key: "production", packages: normalizePackages(tm("services.packages.production")) },
  { id: "edicio", key: "editing", packages: normalizePackages(tm("services.packages.editing")) },
  { id: "altres", key: "pro", packages: normalizePackages(tm("services.packages.pro")) },
]);

useSeoMeta({
  title: () => t("services.seo.title"),
  description: () => t("services.seo.description"),
});
</script>

<style scoped>
.jump {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-300);
  margin-top: var(--space-400);
}

/* ---------- Una família: una fila de la graella de la pàgina ---------- */
.fam {
  display: grid;
  grid-template-columns: 12rem repeat(3, 1fr);
  column-gap: 1.25rem;
  margin-top: clamp(3.5rem, 6vw, 5rem);
  padding-top: 1.25rem;
  border-top: 2px solid var(--content-primary);
  scroll-margin-top: var(--header-height);
}

.fam__title {
  grid-column: 1;
  grid-row: 1;
  padding-top: 0.25rem;
  font-size: 1.6rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.fam__row-label {
  grid-column: 1;
  display: flex;
  align-items: center;
  color: var(--content-secondary);
  font-size: 0.95rem;
  border-top: 1px solid var(--border-default);
}

/* ---------- Opció ---------- */
.option {
  display: grid;
  grid-template-rows: subgrid;
  grid-row: span 3;
  padding-inline: 1.25rem;
  border-radius: var(--radius-md);
}

.option--compare {
  grid-row: span 8;
}

.option--featured {
  background: var(--surface-highlight);
}

/* Altres serveis: la segona fila de tres opcions, separada de la primera */
.option:nth-of-type(4) {
  margin-top: 1.25rem;
}

.option__head {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.35rem;
  padding-block: 1.25rem;
}

.option__badge {
  align-self: flex-start;
  margin-bottom: 0.35rem;
  padding: 0.15rem 0.55rem;
  border-radius: var(--radius-pill);
  background: var(--content-primary);
  color: var(--surface-page);
  font-size: 0.8rem;
  font-weight: var(--font-weight-semibold);
}

.option__title {
  font-size: 1.15rem;
}

.rate-price {
  display: flex;
  align-items: baseline;
  gap: 0.2rem;
  margin-top: 0.4rem;
  white-space: nowrap;
}

.rate-price__amount {
  color: var(--content-primary);
  font-size: 2.2rem;
  font-weight: var(--font-weight-semibold);
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.rate-price__unit {
  color: var(--content-secondary);
  font-weight: var(--font-weight-regular);
  font-size: 0.95rem;
}

.option__value {
  display: flex;
  align-items: center;
  padding-block: 0.8rem;
  border-top: 1px solid var(--border-default);
}

/* A escriptori l'etiqueta és a la columna 1; aquí només la sent el lector de pantalla */
.option__value-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.option__list {
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--content-secondary);
}

.option__list li {
  padding-block: 0.45rem;
  border-top: 1px solid var(--border-default);
}

.option__action {
  align-self: end;
  padding-block: 1.25rem;
}

.option__action .button {
  width: 100%;
}

/* ---------- Descomptes i IVA (Mescla) ---------- */
.fam__extra {
  grid-column: 2 / -1;
  margin: 1.5rem 0 0 1.25rem;
}

.discounts {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 0.5rem 2rem;
  padding-block: 1rem;
  border-block: 1px solid var(--border-default);
}

.discounts__title {
  font-size: 1rem;
}

.discounts__list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--content-secondary);
}

.vat {
  display: inline-block;
  margin-top: 1rem;
  color: var(--content-secondary);
  font-size: 0.9rem;
}

@media (max-width: 1099px) {
  .fam {
    grid-template-columns: 9rem repeat(3, 1fr);
    column-gap: 0.75rem;
  }

  .option {
    padding-inline: 1rem;
  }

  .rate-price__amount {
    font-size: 1.8rem;
  }
}

/* ---------- Mòbil: un bloc per opció ---------- */
@media (max-width: 899px) {
  .fam {
    grid-template-columns: 1fr;
    row-gap: 1rem;
  }

  .fam__title {
    font-size: 1.75rem;
  }

  .fam__row-label {
    display: none;
  }

  .option,
  .option--compare {
    display: block;
    grid-column: 1 !important;
    grid-row: auto;
    padding: 0 1.25rem;
    border: 1px solid var(--border-strong);
  }

  .option--featured {
    border-color: var(--surface-highlight);
  }

  .option:nth-of-type(4) {
    margin-top: 0;
  }

  .option__value {
    justify-content: space-between;
    gap: 1rem;
    text-align: right;
  }

  .option__value-label {
    position: static;
    flex: none;
    width: auto;
    height: auto;
    overflow: visible;
    clip: auto;
    white-space: normal;
    color: var(--content-secondary);
    font-size: 0.9rem;
    text-align: left;
  }

  .fam__extra {
    grid-column: 1;
    margin-left: 0;
  }

  .discounts {
    grid-template-columns: 1fr;
  }
}
</style>
