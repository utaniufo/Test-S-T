/** Brand constants: the one place to change colours or fonts. */
export const FONT_FAMILY = "Roboto Mono Variable";
export const BRAND_YELLOW = "#FAFE39";

export type ThemeId = "yellow" | "black" | "white";
export type FillStyle = "solid" | "outline";

type Theme = {
  label: string;
  background: string;
  ink: string;
  pattern: Record<FillStyle, string>;
};

export const THEMES: Record<ThemeId, Theme> = {
  yellow: {
    label: "Yellow",
    background: BRAND_YELLOW,
    ink: "#000000",
    pattern: { solid: "#0D0D0D", outline: "#FFFFFF" },
  },
  black: {
    label: "Black",
    background: "#000000",
    ink: "#FFFFFF",
    pattern: { solid: BRAND_YELLOW, outline: BRAND_YELLOW },
  },
  white: {
    label: "White",
    background: "#FFFFFF",
    ink: "#000000",
    pattern: { solid: BRAND_YELLOW, outline: "#0D0D0D" },
  },
};
