/** The web app's "Midnight Gold" palette (src/app/globals.css, `--mg-*`). */
export const colors = {
  bg: "#1d2027",
  bgTop: "#232837",
  bgBottom: "#14171c",
  surface: "#262a33",
  surfaceRaised: "#2f333d",
  hover: "rgba(255,255,255,0.05)",
  border: "rgba(255,255,255,0.06)",
  borderStrong: "rgba(255,255,255,0.1)",
  control: "#747985",
  ink: "#edeae3",
  inkSecondary: "#c9c2b4",
  muted: "#a8a296",
  label: "#9a9488",
  gold: "#e9bc22",
  goldHover: "#f2ca42",
  goldWash: "rgba(233,188,34,0.14)",
  goldRing: "rgba(233,188,34,0.55)",
  goldFaint: "rgba(233,188,34,0.25)",
  onGold: "#1d2027",
  danger: "#ff5555",
  track: "rgba(255,255,255,0.08)",
  /** Heat scale for the spending-days map, 0 (none) to 4 (biggest). */
  heat: ["rgba(255,255,255,0.06)", "rgba(233,188,34,0.3)", "rgba(233,188,34,0.52)", "rgba(233,188,34,0.76)", "#e9bc22"],
};

/** Category colors offered when adding a category (same set the web app seeds). */
export const categoryColors = ["#4cc38a", "#f28c4e", "#5ba4f5", "#b58cf2", "#3cc3d6", "#f2716b", "#ee7db3", "#94a3b8"];

export const radius = { xs: 3, sm: 4, md: 8 };

export const fonts = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
};
