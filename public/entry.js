import { connect } from './sync.js'
try {
  if (await connect()) await import('./app.js')
} catch (error) {
  console.error(error)
  document.getElementById('loading').querySelector('span').textContent =
    'Could not open Sidecar. Reload this page to retry.'
}
