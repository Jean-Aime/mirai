import { revalidateTag } from "next/cache";

/**
 * Revalidate one or more cache tags. In the Next.js runtime each tag is
 * invalidated immediately, so public pages and the 3D view pick up admin
 * writes on the next request. Outside a Next request (for example in
 * integration tests) the missing static-generation store is ignored.
 */
export async function revalidateTags(tags: string[]): Promise<void> {
  for (const tag of tags) {
    try {
      revalidateTag(tag);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/static generation store missing|outside a request scope|incrementalCache/i.test(message)) {
        throw error;
      }
    }
  }
}
