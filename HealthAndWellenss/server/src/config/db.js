import mongoose from 'mongoose'
import dns from 'node:dns'

// MongoDB se connect karta hai — connection fail ho to server band kar deta hai
// kyunki bina database ke API ka koi kaam nahi
const connectDB = async () => {
  // Some Windows/ISP resolvers answer SRV lookups in nslookup but not Node's
  // default resolver. Set MONGO_DNS_SERVERS to the working resolver in .env.
  const dnsServers = process.env.MONGO_DNS_SERVERS?.split(',').map((server) => server.trim()).filter(Boolean)
  if (dnsServers?.length) dns.setServers(dnsServers)

  try {
    const conn = await mongoose.connect(process.env.MONGO_URI)
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`)
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}`)
    process.exit(1)
  }
}

export default connectDB
