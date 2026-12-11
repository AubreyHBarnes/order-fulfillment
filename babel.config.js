module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    ['module:react-native-dotenv', {
      moduleName: '@env',
      path: '.env',
    }],
    // Must be last (Reanimated 4 / worklets).
    'react-native-worklets/plugin',
  ]
};