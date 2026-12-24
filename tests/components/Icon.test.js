import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import Icon from "@/components/Icon.vue";

const mask = (wrapper) => wrapper.element.style.getPropertyValue("--icon-url");

describe("Icon", () => {
  it("shows Font Awesome classes, after the classes it is given", () => {
    const wrapper = mount(Icon, {
      props: { icon: "fas fa-house" },
      attrs: { class: "fa-fw" },
    });

    expect(wrapper.attributes("class")).toBe("fa-fw fas fa-house");
    expect(wrapper.attributes("style")).toBeUndefined();
  });

  it("draws an SVG from a path or a URL", () => {
    const path = mount(Icon, { props: { icon: "assets/icons/app.svg" } });
    const url = mount(Icon, {
      props: { icon: "https://example.com/app.svg" },
      attrs: { class: "fa-fw", style: "font-size: 12px" },
    });

    expect(path.classes()).toEqual(["icon-url"]);
    expect(mask(path)).toBe(
      `url("${new URL("assets/icons/app.svg", document.baseURI).href}")`,
    );
    expect(url.attributes("class")).toBe("fa-fw icon-url");
    expect(url.element.style.fontSize).toBe("12px");
    expect(mask(url)).toBe('url("https://example.com/app.svg")');
  });

  it("keeps the URL a single string", () => {
    const wrapper = mount(Icon, {
      props: { icon: 'data:image/svg+xml,<svg a="1"/>' },
    });

    expect(mask(wrapper)).toBe('url("data:image/svg+xml,<svg a=\\"1\\"/>")');
  });

  it("shows nothing for a URL that can't be read", () => {
    const wrapper = mount(Icon, { props: { icon: "https://a b/app.svg" } });

    expect(wrapper.find("i").exists()).toBe(false);
  });
});
