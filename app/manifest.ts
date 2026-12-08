import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gestão Condominial",
    short_name: "Condomínios",
    description:
      "Sistema multiempresa para administração de condomínios e expedição.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f172a",
    lang: "pt-BR",
  };
}
