import { defineCollection, defineContentConfig, z } from "@nuxt/content";

export default defineContentConfig({
  collections: {
    resources: defineCollection({
      type: "page",
      source: "resources/**/*.md",
      schema: z.object({
        id: z.string().optional(),
        locale: z.string().optional(),
        canonicalPath: z.string().optional(),
        category: z.string().optional(),
        categorySlug: z.string().optional(),
        canonicalCategorySlug: z.string().optional(),
        module: z.string().optional(),
        level: z.number().optional(),
        seq: z.number().optional(),
        tags: z.string().optional(),
        subtitle: z.string().optional(),
        // the one-line summary. Not `excerpt`: the content library overwrites that name with the text before <!--more-->
        summary: z.string().optional(),
        publishedAt: z.string().optional(), // YYYY-MM-DD: the day the article came out; the list is ordered by it
        resourceType: z.string().optional(),
        estMinutes: z.number().nullable().optional(),
        monetization: z.string().optional(),
        cta: z.string().optional(),
        prereqIds: z.array(z.string()).optional(),
      }),
    }),
  },
});
