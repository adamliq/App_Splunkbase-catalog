const path = require('path');
const { merge } = require('webpack-merge');
const baseConfig = require('@splunk/webpack-configs').default;

module.exports = merge(baseConfig, {
  entry: {
    overview: './src/overview/index.jsx',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    chunkFilename: '[name].[contenthash].js',
  },
});
