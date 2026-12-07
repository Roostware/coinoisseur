import * as fs from "node:fs";
import * as path from "node:path";
import { aws_cognito as cognito } from "aws-cdk-lib";

/**
 * Cognito managed login (v2) styled with the Roostware "Midnight Gold" design system, so the
 * hosted sign-in pages match the app. Colors are the system's tokens flattened onto their
 * grounds, because the branding settings take opaque RRGGBBAA values.
 *
 * The settings document is complete (not a patch over Cognito's defaults) so the result does not
 * depend on the defaults. Shape: `aws cognito-idp describe-managed-login-branding-by-client
 * --return-merged-resources`.
 */

const ASSET_DIR = path.join(__dirname, "..", "assets", "login");

/** "#RRGGBB" -> "rrggbbff" (opaque). */
const c = (hex: string) => `${hex.replace("#", "").toLowerCase()}ff`;

const T = {
  bg: "#1d2027",
  surface: "#262a33",
  raised: "#2f333d",
  // rgba(255,255,255,0.06) / 0.10 over `surface`
  border: "#33373f",
  borderStrong: "#3c3f47",
  borderControl: "#747985",
  ink: "#edeae3",
  inkSecondary: "#c9c2b4",
  inkMuted: "#a8a296",
  inkLabel: "#9a9488",
  gold: "#e9bc22",
  goldHover: "#f2ca42",
  onGold: "#1d2027",
  danger: "#ff5555",
  easy: "#3fae7f",
  medium: "#eba337",
};

const RADIUS_SM = 4;
const RADIUS_MD = 8;

/** A button that is outlined with `border-control` and fills with `raised` on hover. */
const outlinedButton = {
  defaults: { backgroundColor: c(T.surface), borderColor: c(T.borderControl), textColor: c(T.inkSecondary) },
  hover: { backgroundColor: c(T.raised), borderColor: c(T.inkLabel), textColor: c(T.ink) },
  active: { backgroundColor: c(T.raised), borderColor: c(T.ink), textColor: c(T.ink) },
};

const status = (indicator: string) => ({
  backgroundColor: c(T.surface),
  borderColor: c(indicator),
  indicatorColor: c(indicator),
});

// The design system is dark only, so the palette below is used for both the light and dark mode
// blocks. The page itself is set to Cognito's *light* scheme (see colorSchemeMode): in Cognito's
// DARK scheme its own built-in dark tokens (`.awsui-dark-mode`) out-rank the branding's `body`
// tokens, so the card, inputs and links would keep Cognito's navy and blue instead of this palette.
const dark = {
  secondaryButton: outlinedButton,
  form: { backgroundColor: c(T.surface), borderColor: c(T.border) },
  alert: { error: { backgroundColor: c(T.raised), borderColor: c(T.danger) } },
  pageBackground: { color: c(T.bg) },
  pageText: { bodyColor: c(T.inkSecondary), headingColor: c(T.ink), descriptionColor: c(T.inkMuted) },
  primaryButton: {
    defaults: { backgroundColor: c(T.gold), textColor: c(T.onGold) },
    hover: { backgroundColor: c(T.goldHover), textColor: c(T.onGold) },
    active: { backgroundColor: c(T.gold), textColor: c(T.onGold) },
    disabled: { backgroundColor: c(T.borderStrong), borderColor: c(T.borderStrong) },
  },
  pageChrome: { borderColor: c(T.border), background: { color: c(T.bg) } },
  idpButton: outlinedButton,
  dropDown: {
    defaults: { itemBackgroundColor: c(T.raised) },
    hover: { itemBackgroundColor: c(T.borderStrong), itemBorderColor: c(T.borderControl), itemTextColor: c(T.ink) },
    match: { itemBackgroundColor: c(T.raised), itemTextColor: c(T.gold) },
  },
  input: {
    defaults: { backgroundColor: c(T.bg), borderColor: c(T.borderControl) },
    placeholderColor: c(T.inkLabel),
  },
  inputDescription: { textColor: c(T.inkMuted) },
  optionControls: {
    defaults: { backgroundColor: c(T.bg), borderColor: c(T.borderControl) },
    selected: { backgroundColor: c(T.gold), foregroundColor: c(T.onGold) },
  },
  statusIndicator: {
    success: status(T.easy),
    pending: { indicatorColor: c(T.inkLabel) },
    warning: status(T.medium),
    error: status(T.danger),
  },
  divider: { borderColor: c(T.borderStrong) },
  focusState: { borderColor: c(T.gold) },
  inputLabel: { textColor: c(T.ink) },
  // Cognito does not underline links, and cream-on-cream would not read as a link, so they are gold.
  link: { defaults: { textColor: c(T.gold) }, hover: { textColor: c(T.goldHover) } },
};

export const loginBrandingSettings = {
  components: {
    secondaryButton: { lightMode: dark.secondaryButton, darkMode: dark.secondaryButton },
    form: {
      lightMode: dark.form,
      darkMode: dark.form,
      borderRadius: RADIUS_MD,
      backgroundImage: { enabled: false },
      logo: { enabled: true, location: "CENTER", position: "TOP", formInclusion: "IN" },
    },
    alert: { lightMode: dark.alert, darkMode: dark.alert, borderRadius: RADIUS_MD },
    favicon: { enabledTypes: ["SVG"] },
    pageBackground: { image: { enabled: true }, lightMode: dark.pageBackground, darkMode: dark.pageBackground },
    pageText: { lightMode: dark.pageText, darkMode: dark.pageText },
    phoneNumberSelector: { displayType: "TEXT" },
    primaryButton: { lightMode: dark.primaryButton, darkMode: dark.primaryButton },
    pageFooter: {
      lightMode: dark.pageChrome,
      darkMode: dark.pageChrome,
      backgroundImage: { enabled: false },
      logo: { enabled: false, location: "START" },
    },
    pageHeader: {
      lightMode: dark.pageChrome,
      darkMode: dark.pageChrome,
      backgroundImage: { enabled: false },
      logo: { enabled: false, location: "START" },
    },
    idpButton: { standard: { lightMode: dark.idpButton, darkMode: dark.idpButton }, custom: {} },
  },
  componentClasses: {
    dropDown: { lightMode: dark.dropDown, darkMode: dark.dropDown, borderRadius: RADIUS_SM },
    input: { lightMode: dark.input, darkMode: dark.input, borderRadius: RADIUS_SM },
    inputDescription: { lightMode: dark.inputDescription, darkMode: dark.inputDescription },
    buttons: { borderRadius: RADIUS_SM },
    optionControls: { lightMode: dark.optionControls, darkMode: dark.optionControls },
    statusIndicator: { lightMode: dark.statusIndicator, darkMode: dark.statusIndicator },
    divider: { lightMode: dark.divider, darkMode: dark.divider },
    idpButtons: { icons: { enabled: true } },
    focusState: { lightMode: dark.focusState, darkMode: dark.focusState },
    inputLabel: { lightMode: dark.inputLabel, darkMode: dark.inputLabel },
    link: { lightMode: dark.link, darkMode: dark.link },
  },
  categories: {
    form: {
      sessionTimerDisplay: "NONE",
      instructions: { enabled: false },
      languageSelector: { enabled: false },
      // The default illustrations are blue and would clash with the palette.
      displayGraphics: false,
      location: { horizontal: "CENTER", vertical: "CENTER" },
    },
    auth: {
      federation: { interfaceStyle: "BUTTON_LIST", order: [] },
      authMethodOrder: [
        [
          { display: "BUTTON", type: "FEDERATED" },
          { display: "INPUT", type: "USERNAME_PASSWORD" },
        ],
      ],
    },
    global: {
      // Deliberately LIGHT, see the note above `dark`. The palette is dark either way.
      colorSchemeMode: "LIGHT",
      pageFooter: { enabled: false },
      pageHeader: { enabled: false },
      spacingDensity: "REGULAR",
    },
    signUp: { acceptanceElements: [{ enforcement: "NONE", textKey: "en" }] },
  },
};

/** The same SVG for both color modes, so the page looks the same whichever scheme Cognito picks. */
function svgAsset(
  file: string,
  category: string,
  resourceId?: string,
): cognito.CfnManagedLoginBranding.AssetTypeProperty[] {
  const bytes = fs.readFileSync(path.join(ASSET_DIR, file)).toString("base64");
  return (["LIGHT", "DARK"] as const).map((colorMode) => ({
    category,
    colorMode,
    extension: "SVG",
    bytes,
    ...(resourceId ? { resourceId } : {}),
  }));
}

/** Which identity providers exist on the user pool (an icon can only be attached to one that does). */
export interface EnabledProviders {
  google?: boolean;
  apple?: boolean;
  microsoft?: boolean;
}

export function loginBrandingAssets(enabled: EnabledProviders): cognito.CfnManagedLoginBranding.AssetTypeProperty[] {
  const assets = [
    // Cognito requires logo assets to be between 1:1 and 4:1 (width:height); the lockup is 274x72 (3.8:1).
    ...svgAsset("form-logo.svg", "FORM_LOGO"),
    // The Midnight Gold ground with coins drifting at different depths. Plain SVG (no scripts or
    // external references); its slow motion stops under prefers-reduced-motion. Drawn to survive
    // being cropped to any screen shape, since Cognito decides how it is fitted.
    ...svgAsset("page-background.svg", "PAGE_BACKGROUND"),
    ...svgAsset("favicon.svg", "FAVICON_SVG"),
  ];
  // Resource ids are the identity provider names; Cognito rejects an icon for a provider that
  // is not on the pool, so each icon is included only when its provider is configured.
  if (enabled.google) assets.push(...svgAsset("idp-google.svg", "IDP_BUTTON_ICON", "Google"));
  if (enabled.apple) assets.push(...svgAsset("idp-apple.svg", "IDP_BUTTON_ICON", "SignInWithApple"));
  if (enabled.microsoft) assets.push(...svgAsset("idp-microsoft.svg", "IDP_BUTTON_ICON", "Microsoft"));
  return assets;
}
