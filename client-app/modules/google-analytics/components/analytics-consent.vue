<template>
  <div class="analytics-consent" :class="{ 'analytics-consent--collapsed': !isOpen }">
    <VcWidget
      v-if="isOpen"
      class="analytics-consent__panel"
      size="sm"
      prepend-icon="cookie"
      :title="$t('google_analytics.consent.title')"
      :aria-label="$t('google_analytics.consent.title')"
      data-test-id="analytics-consent-section"
      @keydown.esc.stop="close"
    >
      <template #append>
        <VcButton
          ref="closeButton"
          icon="x"
          size="xs"
          variant="ghost"
          color="neutral"
          :aria-label="$t('google_analytics.consent.close')"
          data-test-id="analytics-close-button"
          @click="close"
        />
      </template>

      <div class="analytics-consent__body">
        <p v-if="choice !== null" class="analytics-consent__status">
          {{ choice ? $t("google_analytics.consent.enabled") : $t("google_analytics.consent.disabled") }}
        </p>

        <p>{{ $t("google_analytics.consent.purpose") }}</p>

        <details>
          <summary class="analytics-consent__summary">{{ $t("google_analytics.consent.more") }}</summary>

          <div class="analytics-consent__details">
            <p>{{ $t("google_analytics.consent.data") }}</p>

            <p>{{ $t("google_analytics.consent.retention") }}</p>

            <VcLink external-link="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              {{ $t("google_analytics.consent.privacy") }}
            </VcLink>
          </div>
        </details>

        <div class="analytics-consent__actions">
          <VcButton variant="tonal" color="neutral" data-test-id="analytics-decline-button" @click="choose(false)">
            {{ $t("google_analytics.consent.decline") }}
          </VcButton>

          <VcButton variant="tonal" color="neutral" data-test-id="analytics-allow-button" @click="choose(true)">
            {{ $t("google_analytics.consent.allow") }}
          </VcButton>
        </div>
      </div>
    </VcWidget>

    <VcButton
      v-else
      ref="settingsButton"
      icon="cookie"
      variant="tonal"
      color="neutral"
      :title="$t('google_analytics.consent.settings')"
      data-test-id="analytics-settings-button"
      @click="open"
    />
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watchEffect } from "vue";
import type { VcButton } from "@/ui-kit/components";

interface IEmits {
  (event: "change", allowed: boolean): void;
}

interface IProps {
  choice: boolean | null;
}

const emit = defineEmits<IEmits>();
const props = defineProps<IProps>();

const closeButton = useTemplateRef<InstanceType<typeof VcButton>>("closeButton");
const settingsButton = useTemplateRef<InstanceType<typeof VcButton>>("settingsButton");
const isOpen = ref(false);

watchEffect(() => {
  isOpen.value = props.choice === null;
});

async function open(): Promise<void> {
  isOpen.value = true;
  await nextTick();
  closeButton.value?.focus();
}

async function close(): Promise<void> {
  isOpen.value = false;
  await nextTick();
  settingsButton.value?.focus();
}

function choose(allowed: boolean): void {
  emit("change", allowed);
  void close();
}
</script>

<style lang="scss">
.analytics-consent {
  --inset: theme("spacing.3");
  --bottom: calc(var(--inset) + env(safe-area-inset-bottom));

  @apply fixed start-[--inset] bottom-[--bottom] z-30;

  @media (width >= theme("screens.md")) {
    --inset: theme("spacing.5");
  }

  @media print {
    @apply hidden;
  }

  &--collapsed {
    --vc-button-radius: theme("borderRadius.full");

    // Keep the cookie settings clear of the mobile cart and product action bars.
    @media (width < theme("screens.lg")) {
      --bottom: calc(8rem + env(safe-area-inset-bottom));
    }
  }

  &__panel {
    --vc-widget-title-text-transform: none;
    --vc-widget-shadow: theme("boxShadow.xl");

    @apply w-96 max-w-[calc(100vw-2*var(--inset))] max-h-[calc(100dvh-var(--bottom)-var(--inset))] overflow-y-auto;
  }

  &__body {
    @apply flex flex-col gap-2 text-sm text-neutral-900;
  }

  &__status {
    @apply font-bold;
  }

  &__summary {
    @apply cursor-pointer py-1 font-bold;
  }

  &__details {
    @apply grid gap-2 py-2 text-neutral-700;
  }

  &__actions {
    @apply grid grid-cols-2 gap-2;
  }
}
</style>
