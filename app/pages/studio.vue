<template>
  <div class="container studio">
    <!-- Approved (maqueta 39): the room as a place, a short plain list of what's in it, the gear in its place, and one line to Services -->
    <PageHeader :title="t('nav.studio')" />

    <figure class="room is-pending">
      <span>{{ t("studioPage.pending.room") }}</span>
    </figure>

    <section class="what" aria-labelledby="what-title">
      <h2 id="what-title" class="studio__h2">{{ t("studioPage.whatTitle") }}</h2>
      <dl>
        <div v-for="item in items" :key="item.name">
          <dt>{{ item.name }}</dt>
          <dd>{{ item.value }}</dd>
        </div>
      </dl>
    </section>

    <section class="gear" :aria-label="t('studioPage.gearLabel')">
      <figure v-for="g in gear" :key="g.photo">
        <div class="gear__photo is-pending"><span>{{ g.photo }}</span></div>
        <figcaption>
          <strong>{{ g.name }}</strong>
          <span>{{ t("studioPage.pending.why") }}</span>
        </figcaption>
      </figure>
    </section>

    <HomeListen class="studio__listen" />

    <p class="end">
      <span>{{ t("studioPage.pending.end") }}</span>
      <LocaleLink to="/services" class="link link--standalone">{{ t("nav.services") }}</LocaleLink>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

const { t } = useI18n();

useSeoMeta({
  title: () => t("nav.studio"),
  description: () => t("home.seo.description"),
});

// everything still in brackets is for the owner to fill in
const items = computed(() => [
  { name: t("studioPage.room"), value: t("studioPage.pending.roomValue") },
  { name: t("studioPage.pending.interface"), value: t("studioPage.pending.model") },
  { name: t("studioPage.pending.speakers"), value: t("studioPage.pending.model") },
  { name: t("studioPage.pending.mics"), value: t("studioPage.pending.models") },
  { name: t("studioPage.pending.instruments"), value: t("studioPage.pending.which") },
  { name: t("studioPage.pending.software"), value: t("studioPage.pending.which") },
]);

const gear = computed(() => [
  { name: t("studioPage.pending.rack"), photo: t("studioPage.pending.rackPhoto") },
  { name: t("studioPage.pending.mic"), photo: t("studioPage.pending.micPhoto") },
  { name: t("studioPage.pending.computer"), photo: t("studioPage.pending.computerPhoto") },
]);
</script>

<style scoped>
/* a missing photo: an obvious placeholder that says which photo goes there */
.is-pending {
  display: grid;
  place-items: center;
  margin: 0;
  border-radius: 0.25rem;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--content-primary) 10%, transparent) 0 14px,
    color-mix(in srgb, var(--content-primary) 5%, transparent) 14px 28px
  );
}

.is-pending > span {
  padding: 0.35rem 0.75rem;
  border: 1px dashed color-mix(in srgb, var(--content-primary) 60%, transparent);
  border-radius: 0.35rem;
  background: var(--surface-page);
  font-size: 0.95rem;
  font-weight: 600;
  text-align: center;
}

.room {
  aspect-ratio: 16 / 9;
}

.what,
.gear,
.end {
  margin-top: clamp(3rem, 6vw, 5rem);
}

.studio__h2 {
  margin: 0 0 1rem;
  font-size: 1.25rem;
  font-weight: 650;
  letter-spacing: 0;
  line-height: 1.3;
}

.what dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: clamp(2rem, 5vw, 4rem);
  margin: 0;
}

.what dl > div {
  display: grid;
  grid-template-columns: 9rem 1fr;
  gap: 1rem;
  padding: 0.85rem 0;
  border-top: 1px solid var(--border-default);
}

.what dt {
  font-weight: 600;
}

.what dd {
  margin: 0;
  color: var(--content-secondary);
}

.gear {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(1rem, 2vw, 1.5rem);
}

.gear figure {
  margin: 0;
}

.gear__photo {
  aspect-ratio: 4 / 5;
}

.gear figcaption {
  display: grid;
  gap: 0.25rem;
  margin-top: 0.75rem;
}

.gear figcaption span {
  color: var(--content-secondary);
}

.end {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  align-items: center;
  margin-bottom: clamp(4rem, 8vw, 6rem);
  font-size: 1.1rem;
}

@media (max-width: 899px) {
  .room {
    aspect-ratio: 4 / 3;
  }

  .what dl,
  .gear {
    grid-template-columns: 1fr;
  }

  .what dl > div {
    grid-template-columns: 7.5rem 1fr;
  }

  .gear__photo {
    aspect-ratio: 4 / 3;
  }
}

.studio__listen {
  margin-top: var(--space-600);
}
</style>
