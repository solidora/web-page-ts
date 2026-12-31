import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    exports: true,
    clean: true,
    entry: ["src/index.ts", "src/deterministic.ts"],
    format: ["esm", "cjs"],
    // The addon is the default export too: keep it on `.default` in CommonJS rather than warn.
    outputOptions: { exports: "named" },
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {},
  resolve: {
    tsconfigPaths: true,
  },
});
