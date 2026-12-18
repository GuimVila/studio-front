<template>
  <!-- Approved (maqueta 38): every page opens with the home's small line: the page, the place and the hour -->
  <header class="page-line">
    <div class="page-line__in">
      <span>
        <h1 class="page-line__title">{{ title }}</h1>
        <span> · {{ t("home.door.place") }}</span>
        <ClientOnly><span> · {{ time }}</span></ClientOnly>
      </span>
      <slot name="aside" />
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{ title: string }>();
const { t } = useI18n();
const time = useStudioTime();
</script>
