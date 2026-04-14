module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/*.test.js'],
  // Inline the Babel transform so we don't need a babel.config.js file.
  // (babel.config.js at package root would disable Next.js's SWC compiler.)
  transform: {
    '^.+\\.js$': ['babel-jest', {
      presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
    }],
  },
}
