import { useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
const SCRIPT_ID = 'google-identity-services'

const GoogleSignInButton = ({ mode = 'signin', onCredential }) => {
  const buttonRef = useRef(null)
  const callbackRef = useRef(onCredential)
  const [error, setError] = useState('')
  callbackRef.current = onCredential

  useEffect(() => {
    if (!CLIENT_ID || !buttonRef.current) return undefined
    let cancelled = false
    const render = () => {
      if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          if (!credential || cancelled) return
          setError('')
          try {
            await callbackRef.current(credential)
          } catch (err) {
            setError(err.message || 'Google sign-in failed. Please try again.')
          }
        },
      })
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: 300,
      })
    }

    let script = document.getElementById(SCRIPT_ID)
    if (window.google?.accounts?.id) {
      render()
    } else {
      if (!script) {
        script = document.createElement('script')
        script.id = SCRIPT_ID
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
      }
      script.addEventListener('load', render)
      if (!script.isConnected) document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      script?.removeEventListener('load', render)
    }
  }, [mode])

  return (
    <div className="mt-4">
      {!CLIENT_ID ? (
        <Alert severity="info">Google sign-in needs a Google OAuth client ID to be configured for this website.</Alert>
      ) : (
        <div className="flex justify-center" ref={buttonRef} />
      )}
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
    </div>
  )
}

export default GoogleSignInButton
