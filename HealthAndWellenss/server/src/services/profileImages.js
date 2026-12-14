import { fileURLToPath } from 'node:url'

export const profileImageDirectory = fileURLToPath(new URL('../../uploads/profile-photos/', import.meta.url))
