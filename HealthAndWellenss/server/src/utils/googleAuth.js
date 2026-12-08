import { createPublicKey, verify as verifySignature } from 'node:crypto'
import { httpError } from './httpError.js'

const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
let keyCache = { keys: [], expiresAt: 0 }

const invalidCredential = () => httpError(401, 'Google sign-in could not be verified. Please try again.')

async function getGoogleKeys(forceRefresh = false) {
  if (!forceRefresh && keyCache.expiresAt > Date.now() && keyCache.keys.length) return keyCache.keys
  let response
  try {
    response = await fetch(GOOGLE_KEYS_URL, { signal: AbortSignal.timeout(5000) })
  } catch (err) {
    console.error('Google sign-in public-key request failed', { name: err.name, code: err.code })
    throw httpError(503, 'Google sign-in is temporarily unavailable. Please try again shortly.')
  }
  if (!response.ok) {
    console.error('Google sign-in public-key request rejected', { status: response.status })
    throw httpError(503, 'Google sign-in is temporarily unavailable. Please try again shortly.')
  }
  const { keys = [] } = await response.json()
  const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1] || 3600)
  keyCache = { keys, expiresAt: Date.now() + maxAge * 1000 }
  return keys
}

export async function verifyGoogleCredential(token, clientId) {
  if (typeof token !== 'string' || token.length > 12000) throw invalidCredential()
  const parts = token.split('.')
  if (parts.length !== 3) throw invalidCredential()

  let header
  let claims
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'))
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    throw invalidCredential()
  }
  if (header.alg !== 'RS256' || !header.kid) throw invalidCredential()

  let jwk = (await getGoogleKeys()).find((key) => key.kid === header.kid)
  if (!jwk) jwk = (await getGoogleKeys(true)).find((key) => key.kid === header.kid)
  if (!jwk) throw invalidCredential()

  let signatureValid = false
  try {
    signatureValid = verifySignature(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      createPublicKey({ key: jwk, format: 'jwk' }),
      Buffer.from(parts[2], 'base64url'),
    )
  } catch {
    throw invalidCredential()
  }

  const now = Math.floor(Date.now() / 1000)
  const validIssuer = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com'
  const validAudience = claims.aud === clientId || (Array.isArray(claims.aud) && claims.aud.includes(clientId) && claims.azp === clientId)
  const validTimes = Number.isFinite(claims.iat) && Number.isFinite(claims.exp) && claims.iat <= now + 60 && claims.iat >= now - 3600 && claims.exp > now
  if (!signatureValid || !validIssuer || !validAudience || typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string' || claims.email_verified !== true || !validTimes) {
    throw invalidCredential()
  }
  return claims
}
