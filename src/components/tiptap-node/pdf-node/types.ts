export interface PdfAttrs {
  /** The PDF: an uploaded file's URL or an external link */
  src: string | null;
  /** Original filename if uploaded */
  fileName: string | null;
  /** Height of the viewer in pixels */
  height: number;
  /** Optional caption shown below the viewer */
  caption: string;
}

export const PDF_DEFAULT_HEIGHT = 600;
export const PDF_MIN_HEIGHT = 240;
export const PDF_MAX_HEIGHT = 1600;
