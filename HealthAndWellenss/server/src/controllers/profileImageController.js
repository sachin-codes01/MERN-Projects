import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { profileImageDirectory } from '../services/profileImages.js'
import { httpError } from '../utils/httpError.js'

const MAX_BYTES = 5 * 1024 * 1024
const extensionFor = (bytes) => {
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png'
  if (bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg'
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return ''
}

const imagePath = (filename) => /^[a-f0-9-]+\.(png|jpg|webp)$/.test(filename || '') ? join(profileImageDirectory, filename) : null
const removeFile = async (filename) => {
  const path = imagePath(filename)
  if (!path) return
  try { await unlink(path) } catch (error) { if (error.code !== 'ENOENT') throw error }
}

export const getProfileImage = async (req, res) => {
  const path = imagePath(req.customer.profileImage)
  if (!path) throw httpError(404, 'No profile photo has been uploaded')
  let bytes
  try { bytes = await readFile(path) } catch (error) {
    if (error.code === 'ENOENT') throw httpError(404, 'Profile photo not found')
    throw error
  }
  const extension = req.customer.profileImage.split('.').at(-1)
  res.setHeader('Content-Type', { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[extension])
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.send(bytes)
}

export const uploadProfileImage = async (req, res) => {
  const bytes = req.body
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw httpError(400, 'Choose a JPEG, PNG or WebP image')
  if (bytes.length > MAX_BYTES) throw httpError(413, 'Profile photos must be 5 MB or smaller')
  const extension = extensionFor(bytes)
  if (!extension) throw httpError(400, 'Only JPEG, PNG and WebP images are supported')

  await mkdir(profileImageDirectory, { recursive: true })
  const filename = `${randomUUID()}.${extension}`
  await writeFile(join(profileImageDirectory, filename), bytes, { flag: 'wx' })
  const previousImage = req.customer.profileImage
  req.customer.profileImage = filename
  try {
    await req.customer.save()
  } catch (error) {
    await removeFile(filename)
    throw error
  }
  await removeFile(previousImage)
  res.status(201).json({ success: true, message: 'Profile photo updated', data: { profileImage: filename } })
}

export const removeProfileImage = async (req, res) => {
  const previousImage = req.customer.profileImage
  req.customer.profileImage = ''
  await req.customer.save()
  await removeFile(previousImage)
  res.json({ success: true, message: 'Profile photo removed', data: { profileImage: '' } })
}
