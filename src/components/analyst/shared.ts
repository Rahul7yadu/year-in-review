/** Banner callbacks every tab uses to report results. */
export interface Notify {
  showError: (text: string) => void;
  showInfo: (text: string) => void;
  clearBanner: () => void;
}
