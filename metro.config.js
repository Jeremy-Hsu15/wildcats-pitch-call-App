// metro.config.js
// FIX: expo-router 6 + @react-navigation/core 7 restructured module exports.
// Metro's default resolver doesn't handle the new .js extension imports in
// node_modules ESM bundles. The unstable_enablePackageExports flag below patches this.

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Enable package exports resolution - fixes "Unable to resolve ./findFocusedRoute.js"
// This is required for @react-navigation/core v7+ used by expo-router 6
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
