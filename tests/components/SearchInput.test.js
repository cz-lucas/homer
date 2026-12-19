import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import SearchInput from "@/components/SearchInput.vue";

afterEach(() => window.history.replaceState(null, "", "/"));

const open = async (url) => {
  window.history.replaceState(null, "", url);
  const wrapper = mount(SearchInput, { attachTo: document.body });
  await nextTick();
  return wrapper;
};

const input = (wrapper) => wrapper.find("input").element;

describe("SearchInput", () => {
  it("searches for ?search=term and focuses the search bar", async () => {
    const wrapper = await open("/?search=Git");

    expect(input(wrapper).value).toBe("Git");
    expect(document.activeElement).toBe(input(wrapper));
    expect(wrapper.emitted("input")).toEqual([["git"]]);
  });

  it.each(["/?search", "/?search="])(
    "focuses the search bar for %s without searching",
    async (url) => {
      const wrapper = await open(url);

      expect(input(wrapper).value).toBe("");
      expect(document.activeElement).toBe(input(wrapper));
      expect(wrapper.emitted("input")).toBeUndefined();
    },
  );

  it("leaves the focus alone without ?search", async () => {
    const wrapper = await open("/");

    expect(document.activeElement).not.toBe(input(wrapper));
    expect(wrapper.emitted("input")).toBeUndefined();
  });

  it("keeps the search when the hotkey changes", async () => {
    const wrapper = await open("/");

    await wrapper.find("input").setValue("Git");
    await wrapper.setProps({ hotkey: "Shift" });

    expect(input(wrapper).value).toBe("Git");
  });

  it("ends the search when it goes away", () => {
    const cancel = vi.fn();
    const wrapper = mount(SearchInput, { props: { onSearchCancel: cancel } });

    wrapper.unmount();

    expect(cancel).toHaveBeenCalledOnce();
  });
});
