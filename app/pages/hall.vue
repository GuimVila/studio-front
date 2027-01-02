<template>
  <div class="container hall">
    <PageHeader :title="t('hallPage.title')" />

    <div class="hall__body">
      <!-- the title is a sentence of the owner's, not the product's name -->
      <h2 class="hall__headline" lang="la">{{ story.headline }}</h2>

      <!-- one reading column; chapter titles are quiet and space does the hierarchy -->
      <div class="hall__story" lang="la">
        <template v-for="(chapter, index) in story.chapters" :key="index">
          <section class="chapter" :aria-labelledby="`hall-chapter-${index}`">
            <h3 :id="`hall-chapter-${index}`" class="chapter__title">{{ chapter.title }}</h3>
            <p v-for="(text, i) in chapter.paragraphs" :key="i">{{ text }}</p>
          </section>

          <!-- a photo of the process, wider than the text -->
          <div v-if="index === 0" class="hall__photo" role="img" lang="ca" :aria-label="t('hallPage.pending.photo')">
            <span aria-hidden="true">{{ t("hallPage.pending.photo") }}</span>
          </div>
        </template>

        <p class="hall__out" lang="ca"><span class="placeholder">{{ t("hallPage.pending.link") }}</span></p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
// Filler text with the length the page is designed for, until the owner writes the story.
// It is marked as Latin (lang="la") so screen readers do not read it as Catalan; remove that with the real text.
const story = {
  headline: "Lorem ipsum dolor sit amet, consectetur adipiscing",
  chapters: [
    {
      title: "Lorem ipsum",
      paragraphs: [
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae. Donec velit neque, auctor sit amet aliquam vel, ullamcorper sit amet ligula. Curabitur non nulla sit amet nisl tempus convallis quis ac lectus.",
        "Pellentesque in ipsum id orci porta dapibus. Vivamus magna justo, lacinia eget consectetur sed, convallis at tellus. Nulla quis lorem ut libero malesuada feugiat.",
        "Praesent sapien massa, convallis a pellentesque nec, egestas non nisi. Proin eget tortor risus. Mauris blandit aliquet elit, eget tincidunt nibh pulvinar a. Sed porttitor lectus nibh, vitae pretium urna fermentum eu. Quisque velit nisi, pretium ut lacinia in, elementum id enim.",
      ],
    },
    {
      title: "Dolor sit amet",
      paragraphs: [
        "Curabitur arcu erat, accumsan id imperdiet et, porttitor at sem. Cras ultricies ligula sed magna dictum porta. Vestibulum ac diam sit amet quam vehicula elementum sed sit amet dui. Donec sollicitudin molestie malesuada, nec luctus magna felis sollicitudin mauris.",
        "Nulla porttitor accumsan tincidunt. Vivamus suscipit tortor eget felis porttitor volutpat.",
        "Integer posuere erat a ante venenatis dapibus posuere velit aliquet. Aenean lacinia bibendum nulla sed consectetur. Maecenas faucibus mollis interdum. Etiam porta sem malesuada magna mollis euismod. Cum sociis natoque penatibus et magnis dis parturient montes, nascetur ridiculus mus.",
        "Morbi leo risus, porta ac consectetur ac, vestibulum at eros. Duis mollis, est non commodo luctus, nisi erat porttitor ligula, eget lacinia odio sem nec elit. Fusce dapibus, tellus ac cursus commodo, tortor mauris condimentum nibh.",
      ],
    },
    {
      title: "Consectetur",
      paragraphs: [
        "Sed posuere consectetur est at lobortis. Nullam quis risus eget urna mollis ornare vel eu leo. Vestibulum id ligula porta felis euismod semper. Aenean eu leo quam, pellentesque ornare sem lacinia quam venenatis vestibulum.",
        "Donec ullamcorper nulla non metus auctor fringilla. Cras mattis consectetur purus sit amet fermentum. Nullam id dolor id nibh ultricies vehicula ut id elit. Praesent commodo cursus magna, vel scelerisque nisl consectetur et.",
        "Maecenas sed diam eget risus varius blandit sit amet non magna.",
      ],
    },
  ],
};

useSeoMeta({
  title: () => t("hallPage.title"),
  // not indexed while the text is filler
  robots: "noindex",
});
</script>

<style scoped>
.hall {
  padding-bottom: clamp(4rem, 8vw, 7rem);
}

/* the first screen belongs to the title alone: very large, regular weight.
   The height is capped so tall windows do not leave the title under an empty screen. */
.hall__headline {
  display: flex;
  align-items: flex-end;
  max-width: 15ch;
  min-height: min(calc(100svh - 13rem), 34rem);
  padding-block: clamp(2rem, 5vw, 4rem);
  font-size: clamp(2.75rem, 7.4vw, 6.25rem);
  font-weight: 400;
  line-height: 1;
  letter-spacing: -0.045em;
}

/* one reading column, set in from the left */
.hall__story {
  margin-left: 26%;
  padding-top: clamp(2rem, 5vw, 4rem);
}

.chapter p {
  max-width: 34rem;
  font-size: 1.125rem;
  line-height: 1.7;
}

.chapter p + p {
  margin-top: 1.25em;
}

/* chapter titles are the size of the text; space does the hierarchy */
.chapter__title {
  margin-bottom: 1rem;
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0;
}

.chapter + .chapter,
.hall__photo + .chapter {
  margin-top: clamp(3.5rem, 6vw, 5rem);
}

/* photos run from edge to edge, wider than the text */
.hall__photo {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  width: calc(100% / 0.74);
  margin-top: clamp(3.5rem, 6vw, 5rem);
  margin-left: calc(-26% / 0.74);
  border: 2px dotted var(--content-tertiary);
  border-radius: 0.5rem;
  color: var(--content-secondary);
}

.hall__out {
  margin-top: clamp(3.5rem, 6vw, 5rem);
  font-size: 1.125rem;
}

@media (max-width: 899px) {
  .hall__headline {
    min-height: min(calc(100svh - 11rem), 24rem);
  }

  .hall__story {
    margin-left: 0;
  }

  .hall__photo {
    width: 100%;
    margin-left: 0;
  }

  .chapter p {
    font-size: 1.05rem;
  }
}
</style>
