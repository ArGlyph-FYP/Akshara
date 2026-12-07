/**
 * Rubric help text may mark its key phrases as **bold**. Rater screens show them in bold (RichText in rich.tsx);
 * anything that shows the text as plain words (admin pages, exports) uses plainText. No JSX here, so scripts can use it.
 */
export const BOLD = /\*\*(.+?)\*\*/g;

/** The text without its bold marks. */
export const plainText = (text: string) => text.replace(BOLD, "$1");
