// esto permite abrir el proyecto con npm run dev
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { accesoDemo } from "./tools/accesoDemo.js";
export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const api = loadEnv(mode, process.cwd(), "VITE_").VITE_API_URL;
    if (!api) throw new Error("Configura VITE_API_URL con la URL del Gateway antes de compilar.");
    const url = new URL(api);
    if (!["http:", "https:"].includes(url.protocol) || !["", "/"].includes(url.pathname)
        || url.search || url.hash || url.username || url.password) {
      throw new Error("VITE_API_URL debe contener solo el origen del Gateway, sin /api/v1 ni credenciales.");
    }
    if (process.env.VERCEL && (url.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("En Vercel, VITE_API_URL debe ser la URL HTTPS publica del Gateway en Render.");
    }
  }
  return {
  plugins: [react(), accesoDemo()],
  server: { host: "localhost" },
  preview: { host: "localhost" },
  };
});
