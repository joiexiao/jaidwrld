/**
 * Single source of truth for the page composition mode.
 *
 * Desktop composition is used by desktop-sized viewports and by tablets in
 * landscape. Tablet portrait, phones (including phones in landscape), and
 * narrow desktop windows keep the mobile composition.
 *
 * Keep this query in sync with the `compose` custom variant and the
 * composition token overrides in app/globals.css.
 */
export const COMPOSITION_QUERY =
  "(min-width: 1280px), (orientation: landscape) and (min-width: 1024px) and (min-height: 600px)";
