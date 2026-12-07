import { InMemoryStorageProvider } from './memory'
import { importContract, storageContract } from './contract'

storageContract('InMemoryStorageProvider', {
  create: async () => new InMemoryStorageProvider(),
})

importContract('InMemoryStorageProvider', {
  create: async () => new InMemoryStorageProvider(),
})
