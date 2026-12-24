import { afterEach } from "vitest";
import { disableAutoUnmount, enableAutoUnmount } from "@vue/test-utils";
import fetchCache from "@/utils/fetchCache.js";

disableAutoUnmount();
enableAutoUnmount(afterEach);
afterEach(() => fetchCache.clear());
