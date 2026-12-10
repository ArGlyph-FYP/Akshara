/** Wording of "Save & continue later" in the rating page header and its dialog (one per form language). */
export interface SaveExitText {
  button: string;
  title: string;
  /** Public-link readers come back by opening the same link; readers with an account sign in again. */
  bodyLink: string;
  bodyAccount: string;
  keep: string;
  exit: string;
}

/** English, also the default on pages without a rubric form. */
export const SAVE_EXIT_EN: SaveExitText = {
  button: "Save & continue later",
  title: "Save your progress and leave?",
  bodyLink:
    "Everything you have submitted so far is saved. Your answers on the paragraph on screen are kept in this browser. To come back, open the same survey link again on this device, and you will continue from this paragraph.",
  bodyAccount:
    "Everything you have submitted so far is saved. Your answers on the paragraph on screen are kept on this device only. When you sign in again, you will continue from this paragraph.",
  keep: "Keep rating",
  exit: "Save & exit",
};
