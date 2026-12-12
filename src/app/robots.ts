import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Search engines may read the catalogue; private, personal and endless pages stay out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/account", "/alerts/", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/search", "/compare"],
      },
    ],
    sitemap: `${env.APP_URL}/sitemap.xml`,
    host: env.APP_URL,
  };
}
