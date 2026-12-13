const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// The app reuses the web app's API types (shared/) and its pure formatting helpers (src/lib/).
config.watchFolders = [path.resolve(__dirname, "..", "shared"), path.resolve(__dirname, "..", "src", "lib")];

module.exports = config;
