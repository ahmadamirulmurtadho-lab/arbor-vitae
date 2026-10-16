import application from '../index.js';
import manifest from '../../qa-local/connector-staging-assets.generated.js';
import { createStagingAssets } from './staging-assets.js';
export { ArborConnectorStore, ACMSBackgroundReminderScheduler } from '../index.js';
const assets = createStagingAssets(manifest);
export default {
  ...application,
  fetch(request, env, context) {
    return application.fetch(request, { ...env, ASSETS: assets }, context);
  }
};
