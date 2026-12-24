<template>
  <i v-if="!isUrl" :style="$attrs.style" :class="[$attrs.class, icon]"></i>
  <i
    v-else-if="mask"
    :style="[$attrs.style, mask]"
    :class="[$attrs.class, 'icon-url']"
  ></i>
</template>

<script>
export default {
  name: "Icon",
  inheritAttrs: false,
  props: {
    icon: {
      type: String,
      required: true,
    },
  },
  computed: {
    isUrl() {
      return `${this.icon}`.includes("/");
    },
    mask() {
      try {
        const url = new URL(this.icon, document.baseURI).href;
        return { "--icon-url": `url(${JSON.stringify(url)})` };
      } catch {
        return null;
      }
    },
  },
};
</script>
