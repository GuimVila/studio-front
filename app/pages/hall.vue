<template>
  <div>
    <div class="container"><PageHeader :title="t('hallPage.title')" /></div>

    <!-- the same form as About: an image that stays on the left and the reading on the right -->
    <div class="container hall">
      <div class="hall__photo" role="img" :aria-label="t('hallPage.pending.photo')">
        <span aria-hidden="true">{{ t("hallPage.pending.photo") }}</span>
      </div>

      <div class="hall__story">
        <!-- filler, marked as Latin so screen readers do not read it as Catalan -->
        <p v-for="(text, index) in paragraphs" :key="index" lang="la">{{ text }}</p>
        <p class="hall__out"><span class="placeholder">{{ t("hallPage.pending.link") }}</span></p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();

// Filler text with the length the page is designed for, until the owner writes the story.
const paragraphs = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae. Donec velit neque, auctor sit amet aliquam vel, ullamcorper sit amet ligula. Curabitur non nulla sit amet nisl tempus convallis quis ac lectus.",
  "Pellentesque in ipsum id orci porta dapibus. Vivamus magna justo, lacinia eget consectetur sed, convallis at tellus. Nulla quis lorem ut libero malesuada feugiat.",
  "Praesent sapien massa, convallis a pellentesque nec, egestas non nisi. Proin eget tortor risus. Mauris blandit aliquet elit, eget tincidunt nibh pulvinar a. Sed porttitor lectus nibh, vitae pretium urna fermentum eu. Quisque velit nisi, pretium ut lacinia in, elementum id enim.",
  "Curabitur arcu erat, accumsan id imperdiet et, porttitor at sem. Cras ultricies ligula sed magna dictum porta. Vestibulum ac diam sit amet quam vehicula elementum sed sit amet dui. Donec sollicitudin molestie malesuada, nec luctus magna felis sollicitudin mauris.",
  "Nulla porttitor accumsan tincidunt. Vivamus suscipit tortor eget felis porttitor volutpat.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet. Aenean lacinia bibendum nulla sed consectetur. Maecenas faucibus mollis interdum. Etiam porta sem malesuada magna mollis euismod. Cum sociis natoque penatibus et magnis dis parturient montes, nascetur ridiculus mus.",
  "Morbi leo risus, porta ac consectetur ac, vestibulum at eros. Duis mollis, est non commodo luctus, nisi erat porttitor ligula, eget lacinia odio sem nec elit. Fusce dapibus, tellus ac cursus commodo, tortor mauris condimentum nibh.",
  "Sed posuere consectetur est at lobortis. Nullam quis risus eget urna mollis ornare vel eu leo. Vestibulum id ligula porta felis euismod semper. Aenean eu leo quam, pellentesque ornare sem lacinia quam venenatis vestibulum.",
  "Donec ullamcorper nulla non metus auctor fringilla. Cras mattis consectetur purus sit amet fermentum. Nullam id dolor id nibh ultricies vehicula ut id elit. Praesent commodo cursus magna, vel scelerisque nisl consectetur et.",
  "Maecenas sed diam eget risus varius blandit sit amet non magna.",
];

useSeoMeta({
  title: () => t("hallPage.title"),
  // not indexed while the text is filler
  robots: "noindex",
});
</script>

<style scoped>
/* the measures of About */
.hall {
  display: grid;
  grid-template-columns: minmax(16rem, 5fr) 7fr;
  gap: clamp(2.5rem, 6vw, 6rem);
  align-items: start;
  margin-top: clamp(1rem, 2vw, 1.5rem);
  padding-bottom: clamp(3rem, 6vw, 5rem);
}

.hall__photo {
  position: sticky;
  top: calc(var(--header-height) + var(--space-400));
  display: grid;
  place-items: center;
  width: 100%;
  max-width: 32.4rem;
  aspect-ratio: 1037 / 1367;
  border: 2px dotted var(--content-tertiary);
  border-radius: var(--radius-md);
  color: var(--content-secondary);
}

.hall__story {
  max-width: 38rem;
}

.hall__story p {
  font-size: 1.125rem;
  line-height: 1.7;
  color: var(--content-secondary);
}

.hall__story p + p {
  margin-top: var(--space-300);
}

/* between phone and desktop the two columns stay, with a narrower image */
@media (max-width: 899px) {
  .hall {
    grid-template-columns: minmax(12rem, 2fr) 3fr;
    gap: clamp(1.5rem, 5vw, 2.5rem);
  }

  .hall__story p {
    font-size: 1.05rem;
  }
}

/* phone: one column, the image takes the full width */
@media (max-width: 639px) {
  .hall {
    grid-template-columns: 1fr;
  }

  .hall__photo {
    position: static;
  }
}

/* an image taller than the window must scroll with the page, not stick half hidden */
@media (max-height: 760px) {
  .hall__photo {
    position: static;
  }
}
</style>
