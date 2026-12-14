import crypto from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(crypto.scrypt)
const KEY_LENGTH = 64

export const hashPassword = async (password) => {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = await scrypt(password, salt, KEY_LENGTH)
  return `scrypt$${salt}$${hash.toString('hex')}`
}

export const verifyPassword = async (password, stored) => {
  const [algorithm, salt, value] = String(stored || '').split('$')
  if (algorithm !== 'scrypt' || !salt || !/^[a-f0-9]{128}$/i.test(value || '')) return false
  const expected = Buffer.from(value, 'hex')
  const actual = await scrypt(password, salt, KEY_LENGTH)
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
}
