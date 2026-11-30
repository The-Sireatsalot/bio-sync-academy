/**
 * mock-page-meta.tsx — SSR no-op replacement for PageMeta.
 *
 * During SSR prerender, we inject head metadata directly in the prerender
 * script from the shared routeMeta map. Rendering Helmet tags into the
 * component tree would cause React 19 to inline them in the body output,
 * which is not what we want in the static HTML.
 */
export default function PageMeta(): null {
  return null;
}
