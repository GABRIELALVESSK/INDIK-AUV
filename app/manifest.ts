import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Indik Gestão Condominial",
    short_name: "Indik",
    description:
      "Sistema multiempresa para administração de condomínios e expedição.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ea4c00",
    lang: "pt-BR",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
