import { defineConfig } from "vite";

// Capacitor 앱 안에서는 파일을 상대 경로로 불러와야 하므로 base를 "./"로 둔다.
export default defineConfig({
  base: "./",
  build: { outDir: "dist", emptyOutDir: true },
  server: { host: true }
});
