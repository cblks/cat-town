import { getStore, getDeployStore } from '@netlify/blobs'
import { handleTown } from '../../server/town.mjs'

export default async function town(request, context) {
  const host = new URL(request.url).hostname
  const preview = host.endsWith('.netlify.app') && host.includes('--')
  const openStore = () =>
    (preview ? getDeployStore : getStore)({ name: 'cat-town-v1', consistency: 'strong' })
  return handleTown(request, openStore, { ip: context.ip, adminKey: process.env.CAT_TOWN_ADMIN })
}
