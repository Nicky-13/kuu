// This app lives in an npm workspace, so expo-router is hoisted to the repo
// root's node_modules. Without this, the web dev server hands the browser a
// script address that climbs out of apps/mobile ("/../../node_modules/..."),
// the browser collapses it, and Metro answers 404 — a blank white page.
// Rooting Metro at the workspace makes the address resolvable. Must be set
// before expo/metro-config is loaded.
process.env.EXPO_USE_METRO_WORKSPACE_ROOT ??= '1';

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
